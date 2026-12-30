import { dealNotFound } from "@modules/pipeline/domain/value-object/pipeline-errors";
import { Prisma as Q } from "@generated/prisma/client";
import type {
  DealDependencies,
  DealRevision,
} from "@modules/pipeline/domain/provider/deal-history.interface";
import { AsyncLocalStorage } from "node:async_hooks";
import { appendAccountEvents } from "@core/database/append-account-event";
import { prisma } from "@core/database/prisma/prisma-client";
import { inTransaction } from "@core/database/transaction";
import type { Prisma } from "@generated/prisma/client";
import type { NewAccountEvent } from "@modules/activity/domain/entity/account-event.entity";
import type { IDealHistory } from "@modules/pipeline/domain/provider/deal-history.interface";

// Only deal writes and their history share this scope. No network calls or
// external jobs inside it. A failed history insert rolls back the change.
const scope = new AsyncLocalStorage<Prisma.TransactionClient>();
export const dealClient = () => scope.getStore() ?? prisma;
export function writeDeal<T>(
  run: (tx: Prisma.TransactionClient) => Promise<T>,
) {
  const current = scope.getStore();
  return current ? run(current) : inTransaction(run);
}
export class PrismaDealHistory implements IDealHistory {
  async revision(
    accountId: string,
    id: string,
    dependencies: DealDependencies,
    lock: boolean,
  ): Promise<DealRevision | null> {
    const tx = dealClient();
    const sql = Q.sql;
    const {
      tags,
      contactTags,
      fields,
      contactFields,
      profile,
      fieldIds,
      templates,
    } = dependencies;
    // Lock parents before reading child revisions. New FK references wait on the
    // parents, existing answers and labels are locked in the revision query.
    if (lock) {
      if (dependencies.agentId) {
        // Same order as a routing revision. Acquire these before the snapshot.
        await tx.$queryRaw`SELECT id FROM account WHERE id=${accountId} FOR SHARE`;
        await tx.$queryRaw`SELECT id FROM agent WHERE account_id=${accountId} AND id=${dependencies.agentId} FOR SHARE`;
      }
      await tx.$queryRaw`SELECT d.id FROM deal d JOIN contact c ON c.id=d.contact_id AND c.account_id=d.account_id
        WHERE d.deleted_at IS NULL AND d.id=${id} AND d.account_id=${accountId} FOR UPDATE OF d,c`;
    }
    const share = lock ? sql`FOR SHARE` : Q.empty;
    const labels = (
      deal: boolean,
    ) => sql`(SELECT jsonb_agg(x ORDER BY x.id) FROM
       (SELECT t.id,t.label FROM ${deal ? sql`deal_tag` : sql`contact_tag`} l JOIN tag t ON t.id=l.tag_id AND t.account_id=l.account_id
        WHERE l.account_id=d.account_id AND ${deal ? sql`l.deal_id=d.id` : sql`l.contact_id=c.id`} ${share}) x)`;
    const answers = (
      deal: boolean,
    ) => sql`(SELECT jsonb_agg(x ORDER BY x.id) FROM
       (SELECT f.id,f.xmin::text AS definition,t.xmin::text AS template,l.xmin::text AS link,
        (SELECT v.xmin::text FROM ${deal ? sql`deal_custom_value` : sql`contact_custom_value`} v WHERE v.account_id=d.account_id AND v.field_id=f.id AND
          ${deal ? sql`v.deal_id=d.id` : sql`v.contact_id=c.id`} ${share}) AS answer
        FROM ${deal ? sql`deal_custom_template` : sql`contact_custom_template`} l
        JOIN custom_field_template t ON t.id=l.template_id AND t.account_id=l.account_id
        JOIN custom_field f ON f.template_id=t.id AND f.account_id=l.account_id
        WHERE l.account_id=d.account_id AND ${deal ? sql`l.deal_id=d.id` : sql`l.contact_id=c.id`}
        AND l.deleted_at IS NULL AND t.deleted_at IS NULL AND t.archived_at IS NULL
        ${fieldIds?.length ? sql`AND f.id IN (${Q.join(fieldIds)})` : Q.empty}
        ${templates?.length ? sql`AND t.id IN (${Q.join(templates)})` : Q.empty} ${share}) x)`;
    const [row] = await tx.$queryRaw<Omit<DealRevision, "dependencies">[]>(sql`
      SELECT ${dependencies.agentId ? sql`(SELECT md5(jsonb_build_array(a.policy,a.hears,a.hears_unassigned,a.hears_pipeline_ids)::text) || ':' || COALESCE((SELECT max(version) FROM operation_revision WHERE account_id=d.account_id),0)::text FROM agent a WHERE a.id=${dependencies.agentId} AND a.account_id=d.account_id AND a.active AND a.deleted_at IS NULL)` : sql`NULL::text`} AS authority, d.assignee_agent_id AS owner,d.routing_version AS routing,d.stage_id AS stage,d.status::text AS status,
        d.contact_id AS contact,md5(jsonb_build_array(d.value_cents,d.pipeline_id,
        ${profile ? sql`jsonb_build_array(c.name,c.email,c.phone_id)` : sql`NULL`},
        ${tags ? labels(true) : sql`NULL`},${contactTags ? labels(false) : sql`NULL`},
        ${fields ? answers(true) : sql`NULL`},${contactFields ? answers(false) : sql`NULL`})::text) AS facts
      FROM deal d JOIN contact c ON c.id=d.contact_id AND c.account_id=d.account_id
      WHERE d.deleted_at IS NULL AND d.id=${id} AND d.account_id=${accountId} AND c.deleted_at IS NULL`);
    if (!row && !lock) throw dealNotFound();
    return row ? { ...row, dependencies } : null;
  }

  atomic<T>(run: () => Promise<T>): Promise<T> {
    return writeDeal((tx) => scope.run(tx, run));
  }
  async record(events: NewAccountEvent | NewAccountEvent[]): Promise<void> {
    const tx = scope.getStore();
    if (!tx) throw new Error("A deal's event needs the deal's transaction");
    await appendAccountEvents(tx, events);
  }
}
