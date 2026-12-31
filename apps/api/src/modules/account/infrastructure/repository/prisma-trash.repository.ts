import { injectable } from "tsyringe";
import { Prisma } from "@generated/prisma/client";
import {
  channelsFor,
  effectiveFeatures,
  MAX_BULK_RECORDS,
  MAX_ACCOUNT_WEBHOOKS,
  canViewTrash,
  TRASH_RENAME_LIMIT,
  MAX_CUSTOM_FIELDS_PER_TEMPLATE,
  MAX_CUSTOM_TEMPLATES_PER_ACCOUNT,
  type TrashEntity,
  type TrashItemDTO,
  type TrashRefDTO,
  type TrashListDTO,
  type TrashRestoreDTO,
  type PlatformFeature,
} from "@kacto/shared-types";
import { prisma } from "@core/database/prisma/prisma-client";
import { retryDeadlock } from "@core/database/transaction";
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from "@shared/error";
import { containsPattern } from "@shared/util/search-terms";
import {
  cursorScope,
  scopedCursor,
  decodeCursor,
  encodeCursor,
} from "@shared/util/page-cursor";
import type {
  TrashActor,
  ITrashRepository,
} from "../../domain/repository/trash-repository.interface";

type Tx = Prisma.TransactionClient;
type Scope = TrashActor & { keys: PlatformFeature[] };
const sql = Prisma.sql;
const tables: Record<TrashEntity, Prisma.Sql> = {
  device: sql`device`,
  sector: sql`sector`,
  quick_text: sql`quick_text`,
  knowledge: sql`knowledge_file`,
  campaign: sql`email_campaign`,
  tag: sql`tag`,
  agent: sql`agent`,
  email_template: sql`email_template`,
  template: sql`custom_field_template`,
  field: sql`custom_field`,
  contact: sql`contact`,
  deal: sql`deal`,
  chat: sql`chat`,
  scheduled_message: sql`scheduled_message`,
  member: sql`account_membership`,
  local_message: sql`archived_local_message`,
  chat_note: sql`archived_chat_note`,
  account_webhook: sql`archived_account_webhook`,
  pipeline: sql`pipeline`,
  pipeline_group: sql`pipeline_group`,
  pipeline_stage: sql`pipeline_stage`,
};
async function scope(
  tx: Tx,
  { accountId, userId }: TrashActor,
  entity: TrashEntity,
): Promise<Scope> {
  const member = await tx.account_membership.findFirst({
    where: {
      account_id: accountId,
      user_id: userId,
      role: "ADMIN",
      deleted_at: null,
      user: { status: "ACTIVE", deleted_at: null },
      account: { deleted_at: null },
    },
    select: {
      role: true,
      account: { select: { features: { select: { key: true } } } },
    },
  });
  if (!member) throw new ForbiddenError();
  const keys = effectiveFeatures({
    role: member.role,
    account: member.account.features.map((f) => f.key),
    membership: [],
  });
  if (!canViewTrash(keys, entity)) throw new ForbiddenError();
  return { accountId, userId, keys };
}
const pageSize = 20;
type Row = {
  id: string;
  generation: string;
  version: string;
  label: string;
  deletedAt: Date;
  expiresAt: Date;
  conflict: TrashItemDTO["conflict"];
};
type Selection = Omit<TrashListDTO, "entity"> & {
  target?: TrashRefDTO;
  parent?: TrashRefDTO;
  lock?: boolean;
};
function shape(entity: TrashEntity, scope: Scope, parent?: TrashRefDTO) {
  const accountId = scope.accountId;
  const liveContact = sql`EXISTS(SELECT FROM contact p WHERE p.account_id=r.account_id AND p.id=r.contact_id AND (p.deleted_at IS NULL OR (p.id=${parent?.id ?? null} AND p.deletion_id=${parent?.generation ?? null}::uuid)))`;
  const contactName = sql`(SELECT p.name FROM contact p WHERE p.account_id=r.account_id AND p.id=r.contact_id)`;
  const uniqueName = sql`CASE WHEN EXISTS(SELECT FROM ${tables[entity]} p WHERE p.account_id=r.account_id AND p.deleted_at IS NULL AND lower(p.name)=lower(r.name)) THEN 'duplicate' END`;
  switch (entity) {
    case "account_webhook":
      return {
        label: sql`concat('Webhook · ',left(array_to_string(r.event_types,', '),80),' · ',right(r.id,6))`,
        conflict: sql`CASE WHEN (SELECT count(*) FROM account_webhook w WHERE w.account_id=r.account_id)>=${MAX_ACCOUNT_WEBHOOKS} THEN 'destination' END`,
      };
    case "scheduled_message":
      return {
        label: sql`left(r.body,90)`,
        filter: sql`AND r.status='CANCELED' AND EXISTS(SELECT FROM device d WHERE d.id=r.device_id AND d.account_id=r.account_id AND NOT d.is_notifier AND d.type::text=ANY(${channelsFor(scope.keys)}::text[]))`,
        conflict: sql`CASE WHEN NOT EXISTS(SELECT FROM chat c JOIN device d ON d.id=c.device_id AND d.account_id=c.account_id
          WHERE c.id=r.chat_id AND c.device_id=r.device_id AND c.account_id=r.account_id AND c.deleted_at IS NULL AND d.deleted_at IS NULL) THEN 'destination' END`,
      };
    case "member":
      return {
        label: sql`r.retired_name`,
        filter: sql`AND NOT r.is_owner AND r.retired_name IS NOT NULL AND EXISTS(SELECT FROM "user" u WHERE u.id=r.user_id AND u.deleted_at IS NULL)`,
        conflict: sql`NULL::text`,
      };
    case "local_message":
      return {
        label: sql`left(r.content::jsonb->>'text',90)`,
        filter: sql`AND EXISTS(SELECT FROM message m JOIN device d ON (d.id,d.account_id)=(m.device_id,m.account_id)
          WHERE m.id=r.id AND m.account_id=r.account_id AND m.deleted_at=r.deleted_at AND m.deleted_scope='ME'
          AND m.wa_message_id IS NULL AND m.status='FAILED' AND NOT d.is_notifier AND d.type::text=ANY(${channelsFor(scope.keys)}::text[]))`,
        conflict: sql`CASE WHEN NOT EXISTS(SELECT FROM message m JOIN chat c ON (c.id,c.device_id,c.account_id)=(m.chat_id,m.device_id,m.account_id)
          JOIN device d ON d.id=c.device_id AND d.account_id=c.account_id
          WHERE m.id=r.id AND m.account_id=r.account_id AND c.deleted_at IS NULL AND d.deleted_at IS NULL) THEN 'destination' END`,
      };
    case "chat_note":
      return {
        label: sql`left(r.content::jsonb->>'text',90)`,
        filter: sql`AND EXISTS(SELECT FROM device d WHERE d.account_id=r.account_id AND d.id=r.device_id AND NOT d.is_notifier AND d.type::text=ANY(${channelsFor(scope.keys)}::text[]))`,
        conflict: sql`CASE WHEN NOT EXISTS(SELECT FROM chat c JOIN device d ON d.id=c.device_id AND d.account_id=c.account_id
         WHERE c.id=r.chat_id AND c.account_id=r.account_id AND c.deleted_at IS NULL AND d.deleted_at IS NULL) THEN 'destination' END`,
      };
    case "campaign":
      return {
        label: sql`r.name`,
        filter: sql`AND r.status IN ('CANCELED','COMPLETED')`,
        conflict: sql`NULL::text`,
      };
    case "knowledge":
      return {
        label: sql`r.name`,
        filter: sql`AND r.original IS NOT NULL`,
        conflict: sql`NULL::text`,
      };
    case "quick_text":
      return {
        label: sql`r.title`,
        conflict: sql`CASE WHEN EXISTS (SELECT FROM quick_text p WHERE p.account_id=r.account_id AND p.shortcut_key=r.shortcut_key AND p.deleted_at IS NULL) THEN 'duplicate' END`,
      };
    case "sector":
      return {
        label: sql`r.name`,
        conflict: sql`CASE WHEN EXISTS (SELECT FROM sector p WHERE p.account_id=r.account_id AND p.name_key=r.name_key AND p.deleted_at IS NULL) THEN 'duplicate' END`,
      };
    case "device":
      return {
        label: sql`r.name`,
        filter: sql`AND NOT r.is_notifier AND r.type::text=ANY(${channelsFor(scope.keys)}::text[])`,
        conflict: sql`CASE WHEN r.type<>'WHATSAPP' THEN 'destination' ELSE ${uniqueName} END`,
      };
    case "tag":
      return {
        label: sql`r.label`,
        conflict: sql`CASE WHEN EXISTS(SELECT FROM tag t WHERE t.account_id=r.account_id AND t.deleted_at IS NULL AND lower(t.label)=lower(r.label)) THEN 'duplicate' END`,
      };
    case "template":
      return { label: sql`r.name`, conflict: uniqueName };
    case "field":
      return {
        label: sql`concat_ws(' · ',(SELECT name FROM custom_field_template t WHERE t.id=r.template_id AND t.account_id=r.account_id),r.label)`,
        conflict: sql`CASE WHEN NOT EXISTS(SELECT FROM custom_field_template t WHERE t.id=r.template_id AND t.account_id=r.account_id AND t.deleted_at IS NULL AND t.archived_at IS NULL AND t.rollout_version IS NULL) THEN 'destination'
       WHEN EXISTS(SELECT FROM custom_field other WHERE other.template_id=r.template_id AND other.account_id=r.account_id AND other.deleted_at IS NULL AND lower(other.label)=lower(r.label)) THEN 'duplicate' END`,
      };
    case "agent":
      return {
        label: sql`r.name`,
        conflict: sql`CASE WHEN EXISTS(SELECT FROM agent other WHERE other.account_id=r.account_id AND other.key=r.key AND other.deleted_at IS NULL) THEN 'duplicate' END`,
      };
    case "email_template":
      return { label: sql`r.name`, conflict: sql`NULL::text` };
    case "contact":
      return {
        label: sql`r.name`,
        filter: sql`AND r.merged_into_id IS NULL`,
        conflict: sql`CASE WHEN EXISTS(SELECT FROM contact p WHERE p.account_id=r.account_id AND p.deleted_at IS NULL AND p.email=r.email) THEN 'duplicate' END`,
      };
    case "deal":
      return {
        label: sql`concat_ws(' · ',(SELECT name FROM pipeline WHERE id=r.pipeline_id AND account_id=r.account_id),${contactName})`,
        conflict: sql`CASE WHEN NOT ${liveContact} OR NOT EXISTS (SELECT FROM pipeline p JOIN pipeline_stage s ON s.pipeline_id=p.id AND s.account_id=p.account_id WHERE p.id=r.pipeline_id AND s.id=r.stage_id AND p.account_id=r.account_id AND p.deleted_at IS NULL AND s.deleted_at IS NULL) THEN 'destination' END`,
      };
    case "chat":
      return {
        label: sql`coalesce(r.name,${contactName},r.id)`,
        filter: sql`AND r.type::text=ANY(${channelsFor(scope.keys)}::text[]) AND EXISTS(SELECT FROM device d WHERE d.account_id=${accountId} AND d.id=r.device_id AND NOT d.is_notifier)`,
        conflict: sql`CASE WHEN (NOT r.is_group AND NOT ${liveContact}) OR NOT EXISTS(SELECT FROM device d WHERE d.account_id=r.account_id AND d.id=r.device_id AND d.deleted_at IS NULL) THEN 'destination'
 WHEN EXISTS(SELECT FROM chat p WHERE p.account_id=r.account_id AND p.device_id=r.device_id AND p.id<>r.id AND ((p.deleted_at IS NULL AND p.contact_id=r.contact_id) OR p.jid=coalesce(r.jid,r.retired_jid))) THEN 'duplicate' END`,
      };
    case "pipeline_group":
      return { label: sql`r.name`, conflict: uniqueName };
    case "pipeline":
      return {
        label: sql`r.name`,
        conflict: sql`CASE WHEN NOT EXISTS(SELECT FROM pipeline_group g WHERE g.id=r.group_id AND g.account_id=r.account_id AND g.deleted_at IS NULL) THEN 'destination' ELSE ${uniqueName} END`,
      };
    case "pipeline_stage":
      return {
        label: sql`r.name`,
        conflict: sql`CASE WHEN NOT EXISTS(SELECT FROM pipeline p WHERE p.id=r.pipeline_id AND p.account_id=r.account_id AND p.deleted_at IS NULL) THEN 'destination' WHEN EXISTS(SELECT FROM pipeline_stage s WHERE s.pipeline_id=r.pipeline_id AND s.account_id=r.account_id AND s.deleted_at IS NULL AND lower(s.name)=lower(r.name)) THEN 'duplicate' END`,
      };
  }
}
async function read(
  tx: Tx,
  s: Scope,
  entity: TrashEntity,
  { target, parent, cursor, lock, search, from, to }: Selection = {},
): Promise<TrashItemDTO[]> {
  const after = cursor ? decodeCursor(cursor) : null;
  const { label, conflict, filter } = shape(entity, s, parent);
  const rows = await tx.$queryRaw<
    Row[]
  >(sql`SELECT r.id,r.deletion_id::text AS generation,r.xmin::text AS version,
  ${label} AS label,r.deleted_at AS "deletedAt",r.deleted_at+interval '720 hours' AS "expiresAt",${conflict} AS conflict
  FROM ${tables[entity]} r WHERE r.account_id=${s.accountId} AND r.deleted_at IS NOT NULL AND r.deletion_id IS NOT NULL
  AND r.deleted_at>statement_timestamp() AT TIME ZONE 'UTC' - interval '720 hours'
  ${filter ?? Prisma.empty}
  ${from ? sql`AND r.deleted_at >= ${new Date(from)}` : Prisma.empty}
  ${to ? sql`AND r.deleted_at <= ${new Date(to)}` : Prisma.empty}
  ${search ? sql`AND search_fold(${label}) LIKE ${containsPattern(search)}` : Prisma.empty}
  ${after ? sql`AND (r.deleted_at,r.id)<(${after.at},${after.id})` : Prisma.empty}
  ${target ? sql`AND r.id=${target.id} AND r.deletion_id=${target.generation}::uuid AND r.xmin::text=${target.version}` : Prisma.empty}
  ${parent ? sql`AND r.contact_id=${parent.id} AND r.deletion_id=${parent.generation}::uuid` : Prisma.empty}
  ORDER BY r.deleted_at DESC,r.id DESC LIMIT ${parent ? MAX_BULK_RECORDS : pageSize + 1}
  ${lock ? sql`FOR UPDATE OF r` : Prisma.empty}`);
  return rows.map((row) => ({
    ...row,
    entity,
    deletedAt: row.deletedAt.toISOString(),
    expiresAt: row.expiresAt.toISOString(),
  }));
}
async function children(tx: Tx, s: Scope, parent: TrashRefDTO, lock = false) {
  if (parent.entity !== "contact") return [];
  const result: TrashItemDTO[] = [];
  for (const kind of ["chat", "deal"] as const)
    if (canViewTrash(s.keys, kind))
      result.push(...(await read(tx, s, kind, { parent, lock })));
  if (result.length >= MAX_BULK_RECORDS)
    throw new ValidationError("Up to 1000 records per operation");
  return result;
}
function same(a: TrashRefDTO, b: TrashRefDTO) {
  return (
    a.id === b.id &&
    a.entity === b.entity &&
    a.generation === b.generation &&
    a.version === b.version
  );
}

async function restoreHook(
  tx: Tx,
  s: Scope,
  ids: string[],
  generation: string,
) {
  await tx.$queryRaw`SELECT id FROM account WHERE id=${s.accountId} FOR NO KEY UPDATE`;
  await tx.$queryRaw`SELECT set_config('kacto.operator',${s.userId},true)`;
  return tx.$executeRaw`WITH old AS (
   DELETE FROM archived_account_webhook WHERE account_id=${s.accountId} AND id=ANY(${ids}::text[])
   AND deletion_id=${generation}::uuid AND deleted_at>timezone('UTC',clock_timestamp())-interval '720 hours'
   AND (SELECT count(*) FROM account_webhook WHERE account_id=${s.accountId})<${MAX_ACCOUNT_WEBHOOKS}
   RETURNING *)
   INSERT INTO account_webhook(id,account_id,url,sealed_secret,event_types,pipeline_ids,listens_since,paused_at,pause_reason,updated_at)
   SELECT gen_random_uuid()::text,account_id,'','',event_types,pipeline_ids,now(),now(),'manual',now() FROM old`;
}

async function restoreLocalText(
  tx: Tx,
  s: Scope,
  id: string,
  generation: string,
) {
  // Lock the current destination first. Restore display text only. The failed
  // state stays terminal, without a provider payload or a new send job.
  const [chat] = await tx.$queryRaw<{ id: string }[]>`
    SELECT c.id FROM message m JOIN chat c ON (c.id,c.device_id,c.account_id)=(m.chat_id,m.device_id,m.account_id)
    JOIN device d ON d.account_id=c.account_id AND d.id=c.device_id
    WHERE m.account_id=${s.accountId} AND m.id=${id} AND c.deleted_at IS NULL AND d.deleted_at IS NULL
      AND NOT d.is_notifier AND d.type::text=ANY(${channelsFor(s.keys)}::text[])
    FOR NO KEY UPDATE OF c FOR SHARE OF d`;
  if (!chat) return 0;
  return tx.$executeRaw`WITH saved AS (
    DELETE FROM archived_local_message WHERE account_id=${s.accountId} AND id=${id} AND deletion_id=${generation}::uuid
      AND deleted_at>timezone('UTC',clock_timestamp())-interval '720 hours' RETURNING *
  )
  UPDATE message m SET deleted_at=NULL,deleted_scope=NULL,content_type='text',content=r.content,updated_at=now()
    FROM saved r WHERE m.id=r.id AND m.account_id=r.account_id AND m.chat_id=${chat.id}
      AND m.type='OUTBOUND' AND m.source='dashboard' AND m.status='FAILED' AND m.wa_message_id IS NULL AND m.attempts=0
      AND m.deleted_scope='ME' AND m.deleted_at=r.deleted_at AND m.content_type='system' AND NOT m.has_media AND m.raw IS NULL AND m.outgoing IS NULL`;
}

async function restoreNote(
  tx: Tx,
  s: Scope,
  ids: string[],
  generation: string,
) {
  const saved = await tx.$queryRaw<
    { id: string; chat_id: string; device_id: string }[]
  >`
    WITH valid AS (
      SELECT n.id FROM archived_chat_note n
      JOIN chat c ON (c.id,c.device_id,c.account_id)=(n.chat_id,n.device_id,n.account_id)
      JOIN device d ON d.id=c.device_id AND d.account_id=c.account_id
      WHERE n.account_id=${s.accountId} AND n.id=ANY(${ids}::text[]) AND n.deletion_id=${generation}::uuid
        AND n.deleted_at>timezone('UTC',clock_timestamp())-interval '720 hours'
        AND c.deleted_at IS NULL AND d.deleted_at IS NULL AND NOT d.is_notifier
        AND d.type::text=ANY(${channelsFor(s.keys)}::text[])
        FOR NO KEY UPDATE OF c FOR SHARE OF d
    ), note AS (
      DELETE FROM archived_chat_note n USING valid v WHERE n.id=v.id RETURNING n.*
    )
    INSERT INTO message(id,account_id,device_id,chat_id,type,content_type,content,source,sent_by_user_id,sender_name,occurred_at,edited_at)
      SELECT n.id,n.account_id,n.device_id,n.chat_id,'INTERNAL','note',n.content,'dashboard',u.id,u.name,n.occurred_at,n.edited_at
      FROM note n LEFT JOIN account_membership m ON m.account_id=n.account_id AND m.user_id=n.author_id AND m.deleted_at IS NULL
      LEFT JOIN "user" u ON u.id=m.user_id AND u.deleted_at IS NULL
    RETURNING id,chat_id,device_id`;
  for (const note of saved)
    await tx.$queryRaw`SELECT live_event(${s.accountId},'message.updated',${note.device_id},${note.chat_id},${note.id})::text`;
  return saved.length;
}

async function apply(
  tx: Tx,
  s: Scope,
  entity: TrashEntity,
  ids: string[],
  generation: string,
  name?: string,
) {
  if (!ids.length) return;
  const extra: Prisma.Sql[] = [];
  if (entity === "scheduled_message") {
    const [live] = await tx.$queryRaw<
      unknown[]
    >`SELECT c.id FROM scheduled_message m
      JOIN chat c ON c.id=m.chat_id AND c.device_id=m.device_id AND c.account_id=m.account_id
      JOIN device d ON d.account_id=c.account_id AND d.id=c.device_id
      WHERE m.account_id=${s.accountId} AND m.id=${ids[0]} AND m.status='CANCELED'
       AND c.deleted_at IS NULL AND d.deleted_at IS NULL FOR SHARE OF c,d`;
    if (!live) throw new ConflictError("Unavailable chat");
    extra.push(sql`status='PAUSED',claimed_at=NULL,error=NULL`);
  }
  if (entity === "knowledge")
    extra.push(
      sql`status='pending',failure=NULL,attempts=0,chunks=0,revision=revision+1`,
    );
  if (entity === "chat") extra.push(sql`jid=coalesce(jid,retired_jid)`);
  if (entity === "chat" || entity === "deal") {
    extra.push(
      sql`assignee_user_id=CASE WHEN EXISTS(SELECT FROM account_membership m JOIN "user" u ON u.id=m.user_id WHERE m.account_id=r.account_id AND m.user_id=r.assignee_user_id AND m.deleted_at IS NULL AND u.deleted_at IS NULL AND u.status='ACTIVE') THEN r.assignee_user_id END`,
    );
    extra.push(
      sql`assignee_agent_id=CASE WHEN EXISTS(SELECT FROM agent a WHERE a.account_id=r.account_id AND a.id=r.assignee_agent_id AND a.active AND a.deleted_at IS NULL) THEN r.assignee_agent_id END`,
    );
  }
  if (entity === "pipeline_stage") {
    const [stage] = await tx.$queryRaw<
      { pipeline_id: string }[]
    >`SELECT p.id pipeline_id FROM pipeline p JOIN pipeline_stage x ON p.id=x.pipeline_id AND p.account_id=x.account_id WHERE x.id=${ids[0]} AND p.account_id=${s.accountId} AND p.deleted_at IS NULL FOR UPDATE OF p`;
    if (!stage) throw new ConflictError("Stage unavailable");
    const [end] = await tx.$queryRaw<
      { position: number }[]
    >`UPDATE pipeline_stage SET position=position+1 WHERE account_id=${s.accountId} AND pipeline_id=${stage.pipeline_id} AND kind='EXIT' RETURNING position`;
    if (!end) throw new ConflictError("Stage unavailable");
    extra.push(sql`position=${end.position - 1}`);
  }
  if (name) {
    if (!name.trim() || name.length > (TRASH_RENAME_LIMIT[entity] ?? 0))
      throw new ValidationError("Invalid replacement name");
    extra.push(
      entity === "tag" || entity === "field"
        ? sql`label=${name}`
        : sql`name=${name}`,
    );
  }
  if (entity === "agent")
    extra.push(
      sql`active=false,hears_since=now(),response_webhook_url=NULL,response_webhook_secret=NULL`,
    );
  let publish: string | undefined;
  if (entity === "template") {
    await tx.$queryRaw`SELECT id FROM account WHERE id=${s.accountId} FOR UPDATE`;
    if (
      (await tx.custom_field_template.count({
        where: { account_id: s.accountId, deleted_at: null, archived_at: null },
      })) >= MAX_CUSTOM_TEMPLATES_PER_ACCOUNT
    )
      throw new ConflictError("Template limit");
    extra.push(
      sql`applies_to_contacts=false,applies_to_deals=false,rollout_version=NULL,rollout_failed=false`,
    );
    if (name) publish = ids[0];
  }
  if (entity === "field") {
    const [parent] = await tx.$queryRaw<
      { id: string }[]
    >`SELECT t.id FROM custom_field_template t JOIN custom_field f ON t.id=f.template_id AND t.account_id=f.account_id WHERE f.id=${ids[0]} AND t.account_id=${s.accountId} AND t.deleted_at IS NULL AND t.archived_at IS NULL AND t.rollout_version IS NULL FOR UPDATE OF t`;
    if (!parent) throw new ConflictError("Template unavailable");
    const fields = await tx.custom_field.aggregate({
      where: {
        account_id: s.accountId,
        template_id: parent.id,
        deleted_at: null,
      },
      _count: true,
      _max: { position: true },
    });
    if (fields._count >= MAX_CUSTOM_FIELDS_PER_TEMPLATE)
      throw new ConflictError("Field limit");
    extra.push(sql`position=${(fields._max.position ?? -1) + 1}`);
    publish = parent.id;
  }
  const changes =
    entity === "account_webhook"
      ? await restoreHook(tx, s, ids, generation)
      : entity === "local_message"
        ? await restoreLocalText(tx, s, ids[0]!, generation)
        : entity === "chat_note"
          ? await restoreNote(tx, s, ids, generation)
          : await tx.$executeRaw(sql`UPDATE ${tables[entity]} r SET deleted_at=NULL,updated_at=now() ${extra.length ? sql`,${Prisma.join(extra)}` : Prisma.empty}
 WHERE r.account_id=${s.accountId} AND id=ANY(${ids}::text[]) AND deletion_id=${generation}::uuid`);
  if (changes !== ids.length) throw new ConflictError("Selection changed");
  if (entity === "device")
    await tx.device_whatsapp.create({
      data: { device_id: ids[0]!, auto_connect: false, status: "DISCONNECTED" },
    });
  if (publish) {
    // Publish a new structure without changing linked versions or copying defaults.
    await tx.$executeRaw`WITH published AS (UPDATE custom_field_template SET version=version+1,updated_at=now()
      WHERE id=${publish} AND account_id=${s.accountId} AND deleted_at IS NULL RETURNING *)
      INSERT INTO custom_field_template_version(account_id,template_id,number,name,description,fields)
      SELECT p.account_id,p.id,p.version,p.name,p.description,coalesce((
       SELECT jsonb_agg(jsonb_build_object('id',id,'label',label,'type',type,'options',options,'isRequired',is_required) ORDER BY position,id)
       FROM custom_field WHERE template_id=p.id AND account_id=p.account_id AND deleted_at IS NULL),'[]'::jsonb)
      FROM published p`;
  }
  await tx.$executeRaw`INSERT INTO trash_receipt(account_id,actor_id,entity,record_id,generation)
 SELECT ${s.accountId},${s.userId},${entity},item,${generation}::uuid FROM unnest(${ids}::text[]) item`;
}

@injectable()
export class PrismaTrashRepository implements ITrashRepository {
  async list(
    actor: TrashActor,
    { entity, cursor, search, from, to }: TrashListDTO,
  ) {
    return prisma.$transaction(async (tx) => {
      const account = await scope(tx, actor, entity);
      const position = scopedCursor(
        cursorScope(
          "trash",
          account.accountId,
          account.userId,
          [...account.keys].sort(),
          entity,
          search,
          from,
          to,
        ),
        !search && !from && !to,
      );
      const rows = await read(tx, account, entity, {
        search,
        from,
        to,
        cursor: cursor ? position.decode(cursor) : undefined,
      });
      const items = rows.slice(0, pageSize);
      const last = items.at(-1);
      return {
        items,
        next:
          last && rows.length > pageSize
            ? position.encode(
                encodeCursor({ id: last.id, at: new Date(last.deletedAt) }),
              )
            : null,
      };
    });
  }
  async preview(actor: TrashActor, target: TrashRefDTO) {
    if (target.entity === "member")
      throw new ConflictError("A new invitation is required");
    return prisma.$transaction(async (tx) => {
      const s = await scope(tx, actor, target.entity);
      if (!(await read(tx, s, target.entity, { target })).length)
        throw new NotFoundError("Unavailable");
      return children(tx, s, target);
    });
  }
  async restore(
    actor: TrashActor,
    { target, dependents, name }: TrashRestoreDTO,
  ) {
    if (target.entity === "member")
      throw new ConflictError("A new invitation is required");
    try {
      await retryDeadlock(() =>
        prisma.$transaction(
          async (tx) => {
            const s = await scope(tx, actor, target.entity);
            const [item] = await read(tx, s, target.entity, {
              target,
              lock: true,
            });
            if (!item) throw new NotFoundError("Unavailable");
            if (
              item.conflict &&
              !(
                item.conflict === "duplicate" &&
                name &&
                TRASH_RENAME_LIMIT[target.entity]
              )
            )
              throw new ConflictError("Restore conflict");
            const options = await children(tx, s, target, true);
            if (
              dependents.some(
                (d) => !options.some((r) => same(r, d) && !r.conflict),
              )
            )
              throw new ConflictError("Selection changed");
            await apply(
              tx,
              s,
              target.entity,
              [target.id],
              target.generation,
              name,
            );
            for (const kind of ["chat", "deal"] as const)
              await apply(
                tx,
                s,
                kind,
                dependents.filter((d) => d.entity === kind).map((d) => d.id),
                target.generation,
              );
            const current = await scope(tx, actor, target.entity);
            if (current.keys.join() !== s.keys.join())
              throw new ForbiddenError();
          },
          { timeout: 10000 },
        ),
      );
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        ["P2002", "P2003", "P2010"].includes(e.code) &&
        (e.code !== "P2010" ||
          ["23505", "23503"].includes(String(e.meta?.["code"])))
      )
        throw new ConflictError("Restore conflict");
      throw e;
    }
  }
}
