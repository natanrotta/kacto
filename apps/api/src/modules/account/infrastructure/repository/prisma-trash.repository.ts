import { injectable } from "tsyringe";
import { Prisma } from "@generated/prisma/client";
import {
  channelsFor,
  effectiveFeatures,
  MAX_BULK_RECORDS,
  TRASH_FEATURE,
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
import { decodeCursor, encodeCursor } from "@shared/util/page-cursor";
import type {
  TrashActor,
  ITrashRepository,
} from "../../domain/repository/trash-repository.interface";

type Tx = Prisma.TransactionClient;
type Scope = TrashActor & { keys: PlatformFeature[] };
const sql = Prisma.sql;
const tables: Record<TrashEntity, Prisma.Sql> = {
  contact: sql`contact`,
  deal: sql`deal`,
  chat: sql`chat`,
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
  if (!keys.includes(TRASH_FEATURE[entity])) throw new ForbiddenError();
  return { accountId, userId, keys };
}
const pageSize = 40;
type Row = {
  id: string;
  generation: string;
  version: string;
  label: string;
  deletedAt: Date;
  expiresAt: Date;
  conflict: TrashItemDTO["conflict"];
};
type Selection = {
  cursor?: string;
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
  { target, parent, cursor, lock }: Selection = {},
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
    if (s.keys.includes(TRASH_FEATURE[kind]))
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
  if (name && ["pipeline", "pipeline_group", "pipeline_stage"].includes(entity))
    extra.push(sql`name=${name}`);
  const changes =
    await tx.$executeRaw(sql`UPDATE ${tables[entity]} r SET deleted_at=NULL,updated_at=now() ${extra.length ? sql`,${Prisma.join(extra)}` : Prisma.empty}
 WHERE r.account_id=${s.accountId} AND id=ANY(${ids}::text[]) AND deletion_id=${generation}::uuid`);
  if (changes !== ids.length) throw new ConflictError("Selection changed");
  await tx.$executeRaw`INSERT INTO trash_receipt(account_id,actor_id,entity,record_id,generation)
 SELECT ${s.accountId},${s.userId},${entity},item,${generation}::uuid FROM unnest(${ids}::text[]) item`;
}

@injectable()
export class PrismaTrashRepository implements ITrashRepository {
  async list(actor: TrashActor, { entity, cursor }: TrashListDTO) {
    return prisma.$transaction(async (tx) => {
      const rows = await read(tx, await scope(tx, actor, entity), entity, {
        cursor,
      });
      const items = rows.slice(0, pageSize);
      const last = items.at(-1);
      return {
        items,
        next:
          last && rows.length > pageSize
            ? encodeCursor({ id: last.id, at: new Date(last.deletedAt) })
            : null,
      };
    });
  }
  async preview(actor: TrashActor, target: TrashRefDTO) {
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
                ["pipeline", "pipeline_group", "pipeline_stage"].includes(
                  target.entity,
                )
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
