import { bounded } from "@core/database/bounded-read";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { Prisma } from "@generated/prisma/client";
import {
  PIPELINE_REPORT_MAX_REASONS,
  type DealsReport,
} from "@modules/pipeline/domain/repository/deals-repository.interface";

export async function report(
  accountId: string,
  { from, to }: { from: Date; to: Date },
  onlyPipelineId?: string,
  detailIds?: string[],
  reasonLimit = PIPELINE_REPORT_MAX_REASONS,
): Promise<DealsReport> {
  try {
    const scope = onlyPipelineId
      ? Prisma.sql`AND pipeline_id = ${onlyPipelineId}`
      : Prisma.empty;
    // Keep the global totals while collapsing all omitted pipelines into
    // one group per status, without returning their stages or reasons.
    const detail = (column: Prisma.Sql) =>
      detailIds && !onlyPipelineId
        ? Prisma.sql`CASE WHEN pipeline_id = ANY(${detailIds}::text[]) THEN ${column} END`
        : column;
    const id = detail(Prisma.sql`pipeline_id`);
    const [open, closed, created] = await bounded((tx) =>
      Promise.all([
        tx.$queryRaw<
          {
            pipeline_id: string | null;
            stage_id: string | null;
            deals: number;
            value_cents: bigint;
          }[]
        >`
            SELECT ${id} AS pipeline_id, ${detail(Prisma.sql`stage_id`)} AS stage_id, count(*)::int AS deals,
                   COALESCE(sum(value_cents), 0)::bigint AS value_cents
            FROM deal
            WHERE deleted_at IS NULL AND account_id = ${accountId} ${scope} AND status = 'OPEN'
            GROUP BY 1, 2`,
        tx.$queryRaw<
          {
            pipeline_id: string | null;
            status: "WON" | "LOST";
            lost_reason: string | null;
            overflow: boolean;
            deals: number;
            value_cents: bigint;
          }[]
        >`
            WITH counts AS (
            SELECT ${id} AS pipeline_id, status, ${detail(Prisma.sql`lost_reason`)} AS lost_reason, count(*)::int AS deals,
                   COALESCE(sum(value_cents), 0)::bigint AS value_cents
            FROM deal
            WHERE deleted_at IS NULL AND account_id = ${accountId} ${scope} AND status IN ('WON', 'LOST')
              AND closed_at >= ${from}::timestamp
              AND closed_at < ${to}::timestamp
            GROUP BY 1, 2, 3
            ), ranked AS (
              SELECT *, row_number() OVER (
                PARTITION BY pipeline_id, status
                ORDER BY deals DESC, lost_reason COLLATE "C" ASC NULLS FIRST
              ) > ${reasonLimit} AS overflow
              FROM counts
            )
            SELECT pipeline_id, status, overflow,
                   CASE WHEN NOT overflow THEN lost_reason END AS lost_reason,
                   sum(deals)::int AS deals, sum(value_cents)::bigint AS value_cents
            FROM ranked
            GROUP BY 1, 2, 3, 4`,
        tx.$queryRaw<{ pipeline_id: string | null; deals: number }[]>`
            SELECT ${id} AS pipeline_id, count(*)::int AS deals
            FROM deal
            WHERE deleted_at IS NULL AND account_id = ${accountId} ${scope}
              AND created_at >= ${from}::timestamp
              AND created_at < ${to}::timestamp
            GROUP BY 1`,
      ]),
    );
    return {
      open: open.map((row) => ({
        pipelineId: row.pipeline_id,
        stageId: row.stage_id,
        deals: row.deals,
        valueCents: Number(row.value_cents),
      })),
      closed: closed.map((row) => ({
        pipelineId: row.pipeline_id,
        status: row.status,
        lostReason: row.lost_reason,
        ...(row.overflow && { overflow: true as const }),
        deals: row.deals,
        valueCents: Number(row.value_cents),
      })),
      created: created.map((row) => ({
        pipelineId: row.pipeline_id,
        deals: row.deals,
      })),
    };
  } catch (error) {
    throw mapPrismaError(error);
  }
}
