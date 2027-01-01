import { createHash, randomUUID } from "node:crypto";
import { Prisma } from "@generated/prisma/client";
import { MAX_BULK_RECORDS, type TemplateImpactDTO } from "@kacto/shared-types";
import { admit } from "@core/database/bulk-capacity";
import { allowed } from "@core/database/bulk-permission";
import { appendAccountEvents } from "@core/database/append-account-event";
import {
  SYSTEM_ORIGIN,
  userOrigin,
} from "@modules/activity/domain/value-object/actor";
import { customTemplateChanged } from "@modules/custom-fields/domain/value-object/custom-field-errors";
import { ForbiddenError } from "@shared/error";
import { assertBulkSize } from "@shared/util/bulk";

type Tx = Prisma.TransactionClient;
type Kind = "contact" | "deal";
type Link = {
  kind: Kind;
  id: string;
  stamp: string;
  version: number;
  hidden: string[];
  answers: string[];
  contact: string;
  pipeline: string | null;
};
type Plan = {
  ids: string[];
  revision: string;
  userId?: string;
  defaults?: { id: string; label: string; value: Prisma.JsonValue }[];
  stamp: string;
  batch: string;
};
const sql = Prisma.sql;
function tables(kind: Kind) {
  return kind === "contact"
    ? {
        record: sql`contact`,
        key: sql`contact_id`,
        links: sql`contact_custom_template`,
        values: sql`contact_custom_value`,
      }
    : {
        record: sql`deal`,
        key: sql`deal_id`,
        links: sql`deal_custom_template`,
        values: sql`deal_custom_value`,
      };
}
// Fingerprint membership, hidden fields and presence of answers only. A value
// already filled by a user, including zero, never enters the job payload.
export async function inspectLinks(
  tx: Tx,
  account: string,
  template: string,
  ids?: string[],
  olderThan?: number,
) {
  const rows: Link[] = [];
  for (const kind of ["contact", "deal"] as const) {
    const { record, key, links, values } = tables(kind);
    const selected = await tx.$queryRaw<Link[]>(sql`
  SELECT ${kind}::text kind,o.id,l.xmin::text stamp,l.version,l.hidden_field_ids hidden,
   ${kind === "deal" ? sql`o.contact_id contact,o.pipeline_id pipeline` : sql`o.id contact,NULL::text pipeline`},
   ARRAY(SELECT v.field_id FROM ${values} v JOIN custom_field f ON v.account_id=f.account_id AND v.field_id=f.id
    WHERE v.account_id=l.account_id AND v.${key}=o.id AND f.template_id=l.template_id ORDER BY v.field_id) answers
   FROM ${links} l JOIN ${record} o ON l.${key}=o.id AND l.account_id=o.account_id
   WHERE l.account_id=${account} AND l.template_id=${template} AND l.deleted_at IS NULL AND o.deleted_at IS NULL
    ${olderThan === undefined ? Prisma.empty : sql`AND l.version < ${olderThan}`}
    ${ids ? sql`AND o.id=ANY(${ids}::text[])` : Prisma.empty}
   ORDER BY o.id LIMIT ${MAX_BULK_RECORDS + 1 - rows.length}
    ${ids ? sql`FOR UPDATE OF l,o` : Prisma.empty}`);
    rows.push(...selected);
    if (rows.length > MAX_BULK_RECORDS) break;
  }
  return rows;
}
function fingerprint(links: Link[]) {
  return createHash("sha256").update(JSON.stringify(links)).digest("hex");
}
export function summarize(rows: Link[], ids: string[]): TemplateImpactDTO {
  const fields: TemplateImpactDTO["fields"] = {};
  for (const id of ids) {
    const counts = { empty: 0, preserved: 0 };
    for (const link of rows)
      if (!link.hidden.includes(id))
        counts[link.answers.includes(id) ? "preserved" : "empty"]++;
    fields[id] = counts;
  }
  return { revision: fingerprint(rows), records: rows.length, fields };
}

export async function planRollout(
  tx: Tx,
  account: string,
  template: string,
  approval?: { userId?: string; revision?: string; fillDefaults?: boolean },
  olderThan?: number,
) {
  // Only explicit "update all" targets older links. A save with approved
  // defaults must keep the full set used for its preview fingerprint.
  const links = await inspectLinks(tx, account, template, undefined, olderThan);
  if (links.length) assertBulkSize(links.length);
  const revision = fingerprint(links);
  if (
    (approval?.revision || approval?.fillDefaults) &&
    approval?.revision !== revision
  )
    throw customTemplateChanged();
  const current = await tx.custom_field_template.findFirstOrThrow({
    where: {
      id: template,
      account_id: account,
      deleted_at: null,
      archived_at: null,
    },
    include: { fields: { where: { deleted_at: null } } },
  });
  const plan: Plan = {
    batch: randomUUID(),
    stamp: current.updated_at.toISOString(),
    ids: links.map((l) => l.id),
    revision,
    userId: approval?.userId,
  };
  if (approval?.fillDefaults)
    plan.defaults = current.fields.flatMap((f) =>
      f.default_value === null
        ? []
        : [{ id: f.id, label: f.label, value: f.default_value }],
    );
  await tx.$executeRaw`UPDATE custom_field_template SET rollout_snapshot=${JSON.stringify(plan)}::jsonb WHERE id=${template} AND account_id=${account}`;
}
export async function applyRollout(tx: Tx, accountId: string, id: string) {
  const pending = { moved: 0, isPending: true };
  const empty = { moved: 0, isPending: false };
  if (!(await admit(tx, accountId, null))) return pending;
  const [current] = await tx.$queryRaw<
    { target: number; stamp: Date; plan: Plan | null }[]
  >`
 SELECT rollout_version AS target,updated_at stamp,rollout_snapshot plan FROM custom_field_template
  WHERE id=${id} AND account_id=${accountId} AND archived_at IS NULL AND deleted_at IS NULL AND rollout_version IS NOT NULL AND NOT rollout_failed FOR UPDATE`;
  if (!current) return empty;
  const { target, plan, stamp } = current;
  if (!plan || (plan.defaults && stamp.toISOString() !== plan.stamp))
    throw customTemplateChanged();
  const links = await inspectLinks(tx, accountId, id, plan.ids);
  if (fingerprint(links) !== plan.revision) throw customTemplateChanged();
  let moved = 0;
  for (const kind of ["contact", "deal"] as const) {
    const group = links.filter((l) => l.kind === kind);
    if (!group.length) continue;
    if (
      plan.userId &&
      !(await allowed(tx, {
        kind,
        action: "link",
        account_id: accountId,
        user_id: plan.userId,
        agent_id: null,
        token_id: null,
      }))
    )
      throw new ForbiddenError();
    const { key, links: table, values } = tables(kind);
    moved += await tx.$executeRaw(
      sql`UPDATE ${table} SET version=${target} WHERE template_id=${id} AND account_id=${accountId} AND deleted_at IS NULL AND version<${target} AND ${key}=ANY(${group.map((l) => l.id)}::text[])`,
    );
    if (!plan.defaults?.length) continue;
    const inserted = await tx.$queryRaw<{ id: string; field: string }[]>(sql`
    INSERT INTO ${values}(account_id,${key},field_id,value)
    SELECT l.account_id,l.${key},d.id,d.value FROM ${table} l
      CROSS JOIN jsonb_to_recordset(${JSON.stringify(plan.defaults)}::jsonb) d(id text,value jsonb)
      JOIN custom_field f ON f.id=d.id AND f.account_id=${accountId} AND f.template_id=${id} AND f.deleted_at IS NULL AND f.default_value=d.value
    WHERE l.account_id=${accountId} AND l.template_id=${id} AND l.deleted_at IS NULL AND l.${key}=ANY(${group.map((l) => l.id)}::text[]) AND NOT d.id=ANY(l.hidden_field_ids)
    ON CONFLICT DO NOTHING RETURNING ${key} id,field_id field`);
    const changed = new Set(inserted.map((i) => i.id + ":" + i.field));
    const origin = {
      ...(plan.userId ? userOrigin(plan.userId) : SYSTEM_ORIGIN),
      batchId: plan.batch,
    };
    for (const l of group)
      for (const field of plan.defaults) {
        if (
          !l.hidden.includes(field.id) &&
          !l.answers.includes(field.id) &&
          !changed.has(l.id + ":" + field.id)
        )
          throw customTemplateChanged();
      }
    await appendAccountEvents(
      tx,
      group.flatMap((l) => {
        const customFields = plan
          .defaults!.filter((f) => changed.has(l.id + ":" + f.id))
          .map(({ id, label }) => ({ id, label }));
        return customFields.length
          ? [
              {
                accountId,
                origin,
                contactId: l.contact,
                payload: { customFields },
                ...(kind === "deal"
                  ? {
                      type: "deal.updated" as const,
                      dealId: l.id,
                      pipelineId: l.pipeline!,
                    }
                  : { type: "contact.updated" as const }),
              },
            ]
          : [];
      }),
    );
  }
  await tx.$executeRaw`UPDATE custom_field_template SET rollout_version=NULL,rollout_snapshot=NULL WHERE account_id=${accountId} AND id=${id}`;
  return { moved, isPending: false };
}
