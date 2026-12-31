import { inOrderOf } from "@shared/util/in-order-of";
import { bounded } from "@core/database/bounded-read";
import { plainRichTextSql } from "@core/database/field-filter";
import { filterSql } from "./deal-board";
import type { CardAnswerDTO, ContactDealDTO } from "@kacto/shared-types";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { dealClient } from "./deal-transaction";
import { Prisma } from "@generated/prisma/client";
import { Deal } from "@modules/pipeline/domain/entity/deal.entity";
import type {
  DealCard,
  DealColumnPage,
  DealColumnQuery,
} from "@modules/pipeline/domain/repository/deals-repository.interface";
import { sortsByPosition } from "@modules/pipeline/domain/value-object/deal-cursor";
import {
  include,
  cardInclude,
  assigneeOf,
  toEntity,
  toCard,
} from "./deal-mapping";

export async function findById(
  accountId: string,
  id: string,
): Promise<Deal | null> {
  try {
    const row = await dealClient().deal.findFirst({
      where: { deleted_at: null, id, account_id: accountId },
      include,
    });
    return row ? toEntity(row) : null;
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function findCard(
  accountId: string,
  id: string,
): Promise<DealCard | null> {
  try {
    const row = await dealClient().deal.findFirst({
      where: { deleted_at: null, id, account_id: accountId },
      include: cardInclude,
    });
    return row ? toCard(row) : null;
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function listByContact(
  accountId: string,
  contactId: string,
  limit: number,
  before?: { at: Date; id: string },
): Promise<ContactDealDTO[]> {
  try {
    const rows = await dealClient().deal.findMany({
      where: {
        deleted_at: null,
        account_id: accountId,
        contact_id: contactId,
        ...(before && {
          OR: [
            { created_at: { lt: before.at } },
            { created_at: before.at, id: { lt: before.id } },
          ],
        }),
      },
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      take: limit,
      select: {
        id: true,
        pipeline_id: true,
        stage_id: true,
        status: true,
        value_cents: true,
        stage_entered_at: true,
        created_at: true,
        pipeline: {
          select: { name: true, group: { select: { name: true } } },
        },
        stage: { select: { name: true, color: true } },
        assignee_user: include.assignee_user,
        assignee_agent: include.assignee_agent,
      },
    });
    return rows.map((row) => ({
      id: row.id,
      groupName: row.pipeline.group.name,
      pipelineId: row.pipeline_id,
      pipelineName: row.pipeline.name,
      stageId: row.stage_id,
      stageName: row.stage.name,
      stageColor: row.stage.color,
      status: row.status,
      valueCents: row.value_cents === null ? null : Number(row.value_cents),
      stageEnteredAt: row.stage_entered_at.toISOString(),
      createdAt: row.created_at.toISOString(),
      assignee: assigneeOf(row),
    }));
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function listOpenByAgent(
  accountId: string,
  agentId: string,
  limit: number,
): Promise<DealCard[]> {
  try {
    const rows = await bounded((tx) =>
      tx.deal.findMany({
        where: {
          deleted_at: null,
          account_id: accountId,
          status: "OPEN",
          assignee_agent_id: agentId,
          contact: { deleted_at: null },
        },
        orderBy: [{ stage_entered_at: "asc" }, { id: "asc" }],
        include: cardInclude,
        take: limit,
      }),
    );
    return rows.map((row) => toCard(row));
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function listColumn(
  accountId: string,
  query: DealColumnQuery,
): Promise<DealColumnPage> {
  const { pipelineId, stageId, filter, sort, after, limit } = query;
  const where = filterSql(accountId, pipelineId, filter);
  const byPosition = sortsByPosition(sort);
  const descending = sort === "shortestInStage";
  const stage = stageId
    ? Prisma.sql`AND d.stage_id = ${stageId}`
    : Prisma.empty;
  // The indexes `(stage_id, position)` and `(stage_id, stage_entered_at)`.
  const order = byPosition
    ? Prisma.sql`d.position, d.id`
    : descending
      ? Prisma.sql`d.stage_entered_at DESC, d.id DESC`
      : Prisma.sql`d.stage_entered_at, d.id`;
  const page =
    after?.by === "position" && byPosition
      ? Prisma.sql`AND (d.position, d.id) > (${after.position}, ${after.id})`
      : after?.by === "time" && !byPosition
        ? descending
          ? Prisma.sql`AND (d.stage_entered_at, d.id) < (${after.at}, ${after.id})`
          : Prisma.sql`AND (d.stage_entered_at, d.id) > (${after.at}, ${after.id})`
        : Prisma.empty;
  try {
    // One more row tells whether there is another page.
    const rows = await bounded(
      (tx) => tx.$queryRaw<
        { id: string; position: string; stage_entered_at: Date }[]
      >`
          SELECT d.id, d.position, d.stage_entered_at FROM deal d
          WHERE ${where} ${stage} ${page}
          ORDER BY ${order}
          LIMIT ${limit + 1}`,
    );
    const kept = rows.slice(0, limit);
    const ids = kept.map(({ id }) => id);
    const cards =
      ids.length === 0
        ? []
        : await dealClient().deal.findMany({
            where: { deleted_at: null, account_id: accountId, id: { in: ids } },
            include: cardInclude,
          });
    const pageCards = inOrderOf(ids, cards).map((row) => toCard(row));
    if (pageCards.length && query.cardFields?.length)
      await loadCardValues(accountId, pageCards, query.cardFields);
    const last = kept.at(-1);
    return {
      cards: pageCards,
      next:
        rows.length > limit && last
          ? byPosition
            ? { by: "position", position: last.position, id: last.id }
            : { by: "time", at: last.stage_entered_at, id: last.id }
          : null,
    };
  } catch (error) {
    throw mapPrismaError(error);
  }
}

/** One batched read per selected source, independent of the number of cards. */
async function loadCardValues(
  accountId: string,
  cards: DealCard[],
  keys: string[],
) {
  for (const kind of ["deal", "contact"] as const) {
    const fields = keys
      .filter((key) => key.startsWith(kind + ":"))
      .map((key) => key.slice(kind.length + 1));
    if (!fields.length) continue;
    const record = (card: DealCard) =>
      kind === "deal" ? card.id : card.contact.id;
    const ids = [...new Set(cards.map(record))];
    const source =
      kind === "deal"
        ? Prisma.sql`FROM deal_custom_value v
          JOIN deal_custom_template l ON l.deal_id = v.deal_id AND v.deal_id = ANY(${ids}::text[])`
        : Prisma.sql`FROM contact_custom_value v
          JOIN contact_custom_template l ON l.contact_id = v.contact_id AND v.contact_id = ANY(${ids}::text[])`;
    const recordId =
      kind === "deal" ? Prisma.sql`v.deal_id` : Prisma.sql`v.contact_id`;
    const scalar = Prisma.sql`(v.value #>> '{}')`;
    const rows = await bounded(
      (tx) => tx.$queryRaw<
        (CardAnswerDTO & { id: string; field_id: string })[]
      >`SELECT ${recordId} AS id, v.field_id, COALESCE(field->>'label', f.label) AS label,
          CASE WHEN f.type = 'RICH_TEXT' THEN 'TEXT' ELSE f.type::text END AS type,
          CASE WHEN f.type = 'RICH_TEXT' THEN to_jsonb(left(${plainRichTextSql(scalar)}, 240))
               WHEN f.type = 'TEXT' THEN to_jsonb(left(${scalar}, 240))
               ELSE v.value END AS value,
          CASE WHEN f.type IN ('OPTION', 'MULTI_OPTION') THEN
            (SELECT COALESCE(jsonb_agg(opt), '[]'::jsonb)
               FROM jsonb_array_elements(COALESCE(field->'options', f.options)) opt
               WHERE v.value ? (opt->>'id'))
            ELSE '[]'::jsonb END AS options
       ${source}
       JOIN custom_field f ON f.id = v.field_id AND f.template_id = l.template_id
       JOIN custom_field_template t ON t.id = f.template_id
       JOIN custom_field_template_version version ON version.template_id = l.template_id
         AND version.number = l.version AND version.account_id = v.account_id
       LEFT JOIN LATERAL jsonb_array_elements(version.fields) field ON field->>'id' = v.field_id
       WHERE v.account_id = ${accountId} AND v.field_id = ANY(${fields}::text[])
         AND l.account_id = v.account_id AND f.account_id = v.account_id AND t.account_id = v.account_id
         AND l.deleted_at IS NULL AND NOT (v.field_id = ANY(l.hidden_field_ids))
         AND f.deleted_at IS NULL AND t.deleted_at IS NULL AND t.archived_at IS NULL`,
    );
    const values = new Map<string, Record<string, CardAnswerDTO>>();
    for (const { id, field_id, ...answer } of rows) {
      const answers = values.get(id) ?? {};
      answers[kind + ":" + field_id] = answer;
      values.set(id, answers);
    }
    for (const card of cards) {
      const answers = values.get(record(card));
      if (answers) card.cardValues = { ...card.cardValues, ...answers };
    }
  }
}
