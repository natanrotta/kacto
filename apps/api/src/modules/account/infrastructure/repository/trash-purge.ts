import { prisma } from "@core/database/prisma/prisma-client";
import { Prisma } from "@generated/prisma/client";
import { admit } from "@core/database/bulk-capacity";

const sql = Prisma.sql;
const page = 200;
const inventory = {
  account_webhook: {
    table: sql`archived_account_webhook`,
    reference: null,
    guard: Prisma.empty,
  },
  scheduled_message: {
    table: sql`scheduled_message`,
    reference: null,
    guard: sql`AND r.status='CANCELED'`,
  },
  member: {
    table: sql`account_membership`,
    reference: null,
    guard: sql`AND NOT r.is_owner AND NOT EXISTS(SELECT FROM calendar_event e WHERE e.account_id=r.account_id AND e.user_id=r.user_id)`,
  },
  local_message: {
    table: sql`archived_local_message`,
    reference: null,
    guard: Prisma.empty,
  },
  chat_note: {
    table: sql`archived_chat_note`,
    reference: null,
    guard: Prisma.empty,
  },
  device: {
    table: sql`device`,
    reference: null,
    guard: sql`AND NOT EXISTS(SELECT FROM chat WHERE device_id=r.id AND account_id=r.account_id)`,
  },
  campaign: {
    table: sql`email_campaign`,
    reference: null,
    guard: sql`AND NOT EXISTS(SELECT FROM email_campaign_recipient WHERE campaign_id=r.id AND status IN ('QUEUED','SENDING'))`,
  },
  quick_text: { table: sql`quick_text`, reference: null, guard: Prisma.empty },
  sector: { table: sql`sector`, reference: null, guard: Prisma.empty },
  knowledge: {
    table: sql`knowledge_file`,
    reference: null,
    guard: Prisma.empty,
  },
  tag: { table: sql`tag`, reference: null, guard: Prisma.empty },
  field: { table: sql`custom_field`, reference: null, guard: Prisma.empty },
  email_template: {
    table: sql`email_template`,
    reference: null,
    guard: sql`AND NOT EXISTS (SELECT FROM email_campaign c WHERE c.account_id=r.account_id AND c.template_id=r.id)`,
  },
  agent: {
    table: sql`agent`,
    reference: null,
    guard: sql`
  AND NOT EXISTS(SELECT FROM chat WHERE account_id=r.account_id AND assignee_agent_id=r.id)
  AND NOT EXISTS(SELECT FROM deal WHERE account_id=r.account_id AND assignee_agent_id=r.id)
  AND NOT EXISTS(SELECT FROM ai_action WHERE account_id=r.account_id AND agent_id=r.id)
  AND NOT EXISTS(SELECT FROM pipeline_webhook WHERE account_id=r.account_id AND assignee_agent_id=r.id)
  AND NOT EXISTS(SELECT FROM deal_note WHERE account_id=r.account_id AND author_agent_id=r.id)
  AND NOT EXISTS(SELECT FROM scheduled_message WHERE account_id=r.account_id AND created_by_agent_id=r.id)`,
  },
  chat: {
    table: sql`chat`,
    reference: sql`chat_id`,
    guard: sql`
     AND NOT EXISTS(SELECT FROM scheduled_message s WHERE s.account_id=r.account_id AND s.chat_id=r.id AND (s.deleted_at IS NOT NULL OR s.claimed_at IS NOT NULL))
     AND NOT EXISTS(SELECT FROM archived_chat_note n WHERE n.account_id=r.account_id AND n.chat_id=r.id)
     AND NOT EXISTS(SELECT FROM archived_local_message l JOIN message m ON m.id=l.id AND m.account_id=l.account_id WHERE m.chat_id=r.id AND l.account_id=r.account_id)`,
  },
  deal: { table: sql`deal`, reference: sql`deal_id`, guard: Prisma.empty },
  contact: {
    table: sql`contact`,
    reference: sql`contact_id`,
    guard: sql`
   AND r.merged_into_id IS NULL
   AND NOT EXISTS(SELECT FROM chat c WHERE c.contact_id=r.id AND c.account_id=r.account_id)
   AND NOT EXISTS(SELECT FROM deal d WHERE d.contact_id=r.id AND d.account_id=r.account_id)`,
  },
  pipeline_stage: {
    table: sql`pipeline_stage`,
    reference: null,
    guard: sql`
   AND NOT EXISTS(SELECT FROM deal d WHERE d.stage_id=r.id AND d.account_id=r.account_id)`,
  },
  pipeline: {
    table: sql`pipeline`,
    reference: null,
    guard: sql`
   AND NOT EXISTS(SELECT FROM deal d WHERE d.pipeline_id=r.id AND d.account_id=r.account_id)
   AND NOT EXISTS(SELECT FROM pipeline_stage s WHERE s.pipeline_id=r.id AND s.deleted_at IS NOT NULL AND s.account_id=r.account_id)`,
  },
  pipeline_group: {
    table: sql`pipeline_group`,
    reference: null,
    guard: sql`
   AND NOT EXISTS(SELECT FROM pipeline p WHERE p.group_id=r.id AND p.account_id=r.account_id)`,
  },
};
type Entity = keyof typeof inventory;
type Tx = Prisma.TransactionClient;
type Row = { id: string; account_id: string; generation: string };

/** The remaining rows are the durable cursor. Never use OFFSET over a
 * shrinking set. A failure rolls back both deletion and media handoff. */
async function release(tx: Tx, entity: Entity, row: Row) {
  const { account_id, id } = row;
  const { reference } = inventory[entity];
  if (entity === "contact") {
    // Remove exactly one leaf at a time, never a live survivor or an
    // independently retained dependent. The remaining chain is the cursor.
    const [leaf] = await tx.$queryRaw<{ id: string }[]>`
      WITH RECURSIVE family(id) AS (
       SELECT id FROM contact WHERE account_id=${account_id} AND merged_into_id=${id}
       UNION SELECT c.id FROM contact c JOIN family f ON c.merged_into_id=f.id WHERE c.account_id=${account_id}
      ) SELECT c.id FROM contact c JOIN family f ON f.id=c.id
      WHERE c.account_id=${account_id} AND c.deleted_at IS NOT NULL
      AND NOT EXISTS(SELECT FROM contact child WHERE child.account_id=c.account_id AND child.merged_into_id=c.id)
      ORDER BY c.id LIMIT 1 FOR UPDATE OF c`;
    if (leaf) {
      for (const events of [sql`account_event`, sql`crm_event`]) {
        if (
          (await tx.$executeRaw(
            sql`DELETE FROM ${events} WHERE ctid IN (SELECT ctid FROM ${events} WHERE account_id=${account_id} AND contact_id=${leaf.id} LIMIT ${page})`,
          )) === page
        )
          return false;
      }
      await tx.$executeRaw`DELETE FROM contact_merge WHERE account_id=${account_id} AND from_contact_id=${leaf.id}`;
      await tx.$executeRaw`DELETE FROM contact WHERE account_id=${account_id} AND id=${leaf.id} AND merged_into_id IS NOT NULL AND deleted_at IS NOT NULL`;
      return false;
    }
  }
  if (entity === "campaign") {
    const n =
      await tx.$executeRaw`DELETE FROM email_campaign_recipient WHERE account_id=${account_id} AND campaign_id=${id} AND id IN(SELECT id FROM email_campaign_recipient WHERE account_id=${account_id} AND campaign_id=${id} LIMIT ${page})`;
    if (n === page) return false;
  }
  if (entity === "tag" || entity === "field") {
    const links =
      entity === "tag"
        ? [sql`contact_tag`, sql`deal_tag`]
        : [sql`contact_custom_value`, sql`deal_custom_value`];
    const fk = entity === "tag" ? sql`tag_id` : sql`field_id`;
    for (const table of links) {
      const n = await tx.$executeRaw(
        sql`DELETE FROM ${table} WHERE ctid IN(SELECT ctid FROM ${table} WHERE account_id=${account_id} AND ${fk}=${id} LIMIT ${page})`,
      );
      if (n === page) return false;
    }
  }
  if (entity === "chat") {
    const [result] = await tx.$queryRaw<{ n: number }[]>`
   WITH gone AS (DELETE FROM message WHERE account_id=${account_id} AND chat_id=${id} AND id IN
     (SELECT id FROM message WHERE account_id=${account_id} AND chat_id=${id} ORDER BY occurred_at,id LIMIT ${page})
    RETURNING media_key),
   released AS (INSERT INTO media_deletion(key) SELECT DISTINCT media_key FROM gone WHERE media_key IS NOT NULL ON CONFLICT DO NOTHING)
   SELECT count(*)::int n FROM gone`;
    if (result?.n === page) return false;
  }
  if (reference) {
    const condition = sql`account_id=${account_id} AND ${reference}=${id}`;
    for (const events of entity === "chat"
      ? [sql`account_event`]
      : [sql`account_event`, sql`crm_event`]) {
      const n = await tx.$executeRaw(
        sql`DELETE FROM ${events} WHERE ${condition} AND id IN (SELECT id FROM ${events} WHERE ${condition} LIMIT ${page})`,
      );
      if (n === page) return false;
    }
  }
  return true;
}

/** An administrator cannot extend the TTL by pausing cleanup. Disabled
 * until retention, legal holds and recovery are verified on the deployment. */
export async function purgeTurn(entity: Entity, account?: string) {
  const { table, guard } = inventory[entity];
  return prisma.$transaction(async (tx) => {
    const [control] = await tx.$queryRaw<
      { enabled: boolean }[]
    >`SELECT (enabled OR EXISTS(SELECT FROM crm_purge_pilot) OR EXISTS(SELECT FROM crm_purge_family WHERE entity=${entity})) AS enabled FROM crm_purge_control WHERE id=1`;
    if (!control?.enabled) return false;
    const [record] = await tx.$queryRaw<Row[]>(sql`
    SELECT r.id,r.account_id,r.deletion_id::text generation FROM ${table} r
    WHERE ((SELECT enabled FROM crm_purge_control WHERE id=1) OR EXISTS (SELECT FROM crm_purge_pilot p WHERE p.account_id=r.account_id) OR EXISTS(SELECT FROM crm_purge_family f WHERE f.account_id=r.account_id AND f.entity=${entity})) AND r.deletion_id IS NOT NULL AND r.deleted_at IS NOT NULL
      AND r.deleted_at<=timezone('utc',statement_timestamp())-interval '720 hours'
      ${account ? sql`AND r.account_id=${account}` : Prisma.empty} ${guard}
    ORDER BY r.deleted_at,r.id LIMIT 1 FOR UPDATE OF r SKIP LOCKED`);
    if (!record || !(await admit(tx, record.account_id, null))) return false;
    if (!(await release(tx, entity, record))) return true;
    const { id, account_id, generation } = record;
    const [deleted] = await tx.$queryRaw<
      { avatar: string | null; phone: string | null }[]
    >(sql`
    DELETE FROM ${table} WHERE id=${id} AND account_id=${account_id} AND deletion_id=${generation}::uuid
    RETURNING ${entity === "device" || entity === "contact" || entity === "chat" ? sql`avatar_key` : sql`null::text`} avatar,
     ${entity === "contact" ? sql`phone_id` : sql`null::text`} phone`);
    if (deleted?.avatar)
      await tx.media_deletion.createMany({
        data: [{ key: deleted.avatar }],
        skipDuplicates: true,
      });
    if (deleted?.phone)
      await tx.$executeRaw`DELETE FROM phone WHERE account_id=${account_id} AND id=${deleted.phone} AND owner_type='CONTACT'
     AND NOT EXISTS(SELECT FROM contact WHERE phone_id=${deleted.phone})`;
    if (entity === "contact")
      await tx.$executeRaw`DELETE FROM contact_merge WHERE account_id=${account_id} AND (into_contact_id=${id} OR from_contact_id=${id})`;
    return !!deleted;
  });
}

export async function sweepTrash() {
  const deadline = Date.now() + 5000;
  for (const entity of Object.keys(inventory) as Entity[]) {
    for (let n = 0; n < 20 && Date.now() < deadline; n++)
      if (!(await purgeTurn(entity))) break;
  }
  await prisma.$executeRaw`DELETE FROM crm_batch_receipt WHERE ctid IN(SELECT r.ctid FROM crm_batch_receipt r WHERE crm_purge_permitted(r.account_id) AND confirmed_at<=now()-interval '720 hours' AND NOT EXISTS(SELECT FROM account_event_batch b WHERE b.account_id=r.account_id AND b.batch_id=r.batch_id) LIMIT 500)`;
  await prisma.$executeRaw`DELETE FROM trash_receipt WHERE ctid IN (SELECT ctid FROM trash_receipt WHERE crm_purge_permitted(account_id) AND restored_at<=now()-interval '720 hours' LIMIT 500)`;
  await prisma.$executeRaw`DELETE FROM inbound_review WHERE ctid IN (SELECT ctid FROM inbound_review WHERE crm_purge_permitted(account_id) AND created_at<=now()-interval '720 hours' LIMIT 500)`;
}
