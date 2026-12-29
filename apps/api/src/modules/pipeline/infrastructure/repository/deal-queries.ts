import { inOrderOf } from "@shared/util/in-order-of";
import { bounded } from "@core/database/bounded-read";
import { filterSql } from "./deal-board";
import type { ContactDealDTO } from "@pingo/shared-types";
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
      where: { id, account_id: accountId },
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
      where: { id, account_id: accountId },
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
            where: { account_id: accountId, id: { in: ids } },
            include: cardInclude,
          });
    const last = kept.at(-1);
    return {
      cards: inOrderOf(ids, cards).map((row) => toCard(row)),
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
