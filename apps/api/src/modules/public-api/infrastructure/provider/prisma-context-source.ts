import { Prisma } from "@generated/prisma/client";
import { prisma } from "@core/database/prisma/prisma-client";
import { notACarrier } from "@core/database/reaction-carrier";
import { NotFoundError } from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";
import type {
  Block,
  ContextGetArgs,
} from "../../application/dto/mcp-context-tool.dto";
import type {
  ContextHead,
  ContextSource,
} from "../../application/service/context-source";

const sql = Prisma.sql;
const array = (rows: Prisma.Sql) =>
  sql`COALESCE((SELECT jsonb_agg(x.data) FROM (${rows}) x), '[]'::jsonb)`;

// Only look at links of the selected record. The template version is the
// linked version, not necessarily the latest one. xmin is an equality marker
// for a short-lived cache entry, never an ordering or an authorization token.
function templates(kind: "contact" | "deal", args: ContextGetArgs) {
  const contact = kind === "contact";
  const links = contact
    ? sql`contact_custom_template`
    : sql`deal_custom_template`;
  const values = contact ? sql`contact_custom_value` : sql`deal_custom_value`;
  const owner = contact ? sql`l.contact_id=c.id` : sql`l.deal_id=d.id`;
  const match = contact ? sql`v.contact_id=c.id` : sql`v.deal_id=d.id`;
  const revision =
    args.view === "available"
      ? Prisma.empty
      : sql`,
   'revision',jsonb_build_array(l.xmin::text,l.version,t.xmin::text,s.xmin::text,
   (SELECT jsonb_agg(jsonb_build_array(f.id,f.xmin::text,v.xmin::text) ORDER BY f.id)
    FROM custom_field f LEFT JOIN ${values} v ON v.field_id=f.id AND ${match} AND v.account_id=c.account_id
    WHERE f.template_id=t.id AND f.account_id=c.account_id))`;
  return array(sql`SELECT jsonb_build_object('id',t.id,'name',s.name ${revision}) data
   FROM ${links} l JOIN custom_field_template t ON t.id=l.template_id AND t.account_id=l.account_id
   JOIN custom_field_template_version s ON s.template_id=l.template_id AND s.number=l.version
   WHERE ${owner} AND l.account_id=c.account_id AND l.deleted_at IS NULL AND t.deleted_at IS NULL AND t.archived_at IS NULL
   ${args.templates ? sql`AND t.id IN (${Prisma.join(args.templates)})` : Prisma.empty}
   ${
     args.fields
       ? sql`AND EXISTS (
     SELECT 1 FROM custom_field requested
     WHERE requested.account_id=l.account_id AND requested.template_id=l.template_id
       AND requested.id IN (${Prisma.join(args.fields)})
   )`
       : Prisma.empty
   }
   ORDER BY l.created_at,l.template_id`);
}

// One snapshot resolves the subject, cheap scalar projections and cache
// dependencies. Omitted modules do not contribute subqueries or joins.
export class PrismaContextSource implements ContextSource {
  async head(
    accountId: string,
    args: ContextGetArgs,
    selected: ReadonlySet<Block>,
    agentId?: string,
    channels?: readonly string[],
  ) {
    const { chatId, dealId, contactId } = args;
    const from = chatId
      ? sql`chat h LEFT JOIN contact c ON c.id=h.contact_id AND c.account_id=h.account_id AND c.deleted_at IS NULL
     WHERE h.id=${chatId} AND h.account_id=${accountId} AND h.deleted_at IS NULL AND (h.contact_id IS NULL OR c.id IS NOT NULL)
     ${channels ? (channels.length ? sql`AND h.type::text IN (${Prisma.join([...channels])})` : sql`AND FALSE`) : Prisma.empty}`
      : dealId
        ? sql`deal d JOIN contact c ON c.id=d.contact_id AND c.account_id=d.account_id
      WHERE d.id=${dealId} AND d.account_id=${accountId} AND d.deleted_at IS NULL AND c.deleted_at IS NULL`
        : sql`contact c WHERE c.id=${contactId} AND c.account_id=${accountId} AND c.deleted_at IS NULL`;
    const columns = [sql`'contactId',c.id`];
    const live: Prisma.Sql[] = [];
    const add = (block: Block, expr: Prisma.Sql) => {
      if (selected.has(block)) live.push(sql`${block}::text,${expr}`);
    };
    add(
      "contact.profile",
      sql`CASE WHEN c.id IS NOT NULL THEN jsonb_strip_nulls(jsonb_build_object(
     'id',c.id,'name',c.name,'email',c.email,
     'phone',(SELECT p.e164 FROM phone p WHERE p.id=c.phone_id AND p.account_id=c.account_id AND p.owner_type='CONTACT'),
     'instagramUsername',(SELECT external_id FROM messaging_identity i WHERE i.contact_id=c.id AND i.account_id=c.account_id
     AND channel='INSTAGRAM' AND identifier_type='IG_USERNAME' ORDER BY updated_at DESC,id LIMIT 1))) END`,
    );
    add(
      "contact.tags",
      array(sql`SELECT jsonb_build_object('id',t.id,'label',t.label) data FROM contact_tag l
     JOIN tag t ON t.deleted_at IS NULL AND t.id=l.tag_id AND t.account_id=l.account_id WHERE l.contact_id=c.id AND l.account_id=c.account_id ORDER BY t.id`),
    );
    add(
      "deal.tags",
      array(sql`SELECT jsonb_build_object('id',t.id,'label',t.label) data FROM deal_tag l
     JOIN tag t ON t.deleted_at IS NULL AND t.id=l.tag_id AND t.account_id=l.account_id WHERE l.deal_id=d.id AND l.account_id=d.account_id ORDER BY t.id`),
    );
    add(
      "deal.state",
      sql`jsonb_build_object('id',d.id,'pipelineId',d.pipeline_id,'stageId',d.stage_id,
     'pipeline',(SELECT name FROM pipeline WHERE id=d.pipeline_id AND account_id=d.account_id),
     'stage',(SELECT name FROM pipeline_stage WHERE id=d.stage_id AND account_id=d.account_id),
     'status',d.status,'valueCents',d.value_cents,'agentId',d.assignee_agent_id,'userId',d.assignee_user_id)`,
    );
    add(
      "deal.notes",
      array(sql`SELECT jsonb_build_object('id',n.id,'text',n.text,'at',n.created_at,'agentId',n.author_agent_id,'userId',n.author_user_id) data
     FROM deal_note n WHERE n.deal_id=d.id AND n.account_id=d.account_id ORDER BY n.created_at DESC,n.id DESC LIMIT 1`),
    );
    if (agentId && selected.has("memory"))
      add(
        "memory",
        array(sql`SELECT jsonb_build_object('workId',w.id,'summary',w.summary,'at',w.confirmed_at) data
     FROM agent_work w WHERE w.account_id=${accountId} AND w.agent_id=${agentId}
     AND w.subject_type=${chatId ? "chat" : dealId ? "deal" : "contact"} AND w.subject_id=${chatId ?? dealId ?? contactId}
     AND w.status='done' AND w.summary IS NOT NULL AND w.confirmed_at IS NOT NULL
     ORDER BY w.confirmed_at DESC,w.id DESC LIMIT 2`),
      );
    if (selected.has("contact.fields"))
      columns.push(sql`'contactTemplates',${templates("contact", args)}`);
    if (selected.has("deal.fields"))
      columns.push(sql`'dealTemplates',${templates("deal", args)}`);
    if (selected.has("chat.recent"))
      columns.push(sql`'chat',jsonb_build_object('deviceId',h.device_id,'type',h.type,'isGroup',h.is_group,
     'windowClosesAt',h.close_window_at AT TIME ZONE 'UTC','userId',h.assignee_user_id,'agentId',h.assignee_agent_id),
     'messages',${array(sql`SELECT jsonb_build_array(m.id,m.xmin::text,a.name) data
      FROM message m LEFT JOIN agent a ON a.id=m.sent_by_agent_id AND a.account_id=m.account_id
      WHERE m.chat_id=h.id AND m.account_id=h.account_id AND ${notACarrier("m")}
      ORDER BY m.occurred_at DESC,m.id DESC LIMIT 3`)}`);
    columns.push(
      sql`'live',jsonb_build_object(${live.length ? Prisma.join(live) : Prisma.empty})`,
    );
    const [row] = await prisma.$queryRaw<{ data: ContextHead }[]>(
      sql`SELECT jsonb_build_object(${Prisma.join(columns)}) data FROM ${from}`,
    );
    if (!row)
      throw new NotFoundError(
        "Subject not found",
        undefined,
        chatId
          ? ErrorCodes.CHAT_NOT_FOUND
          : dealId
            ? ErrorCodes.DEAL_NOT_FOUND
            : ErrorCodes.CONTACT_NOT_FOUND,
      );
    return row.data;
  }
}
