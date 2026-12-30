import { injectable } from "tsyringe";
import { bounded } from "@core/database/bounded-read";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { Prisma } from "@generated/prisma/client";
import type {
  IPipelineAnalytics,
  PipelinePeriod,
  ConversionQuery,
  OutcomeCounts,
  StageDurations,
} from "../../domain/repository/pipeline-analytics.interface";

const counts = Prisma.sql`count(*)::int AS created,
    count(*) FILTER(WHERE status='WON')::int AS won,
    count(*) FILTER(WHERE status='LOST')::int AS lost,
    count(*) FILTER(WHERE status='OPEN')::int AS open`;

@injectable()
export class PrismaPipelineAnalytics implements IPipelineAnalytics {
  async conversion(
    { accountId, pipelineId, from, to, groupBy }: ConversionQuery,
    limit: number,
    after?: string,
  ) {
    // Fan out only for group counts. Totals always read the distinct cohort.
    const keys =
      groupBy === "source"
        ? Prisma.sql`c.source AS key,c.source AS label`
        : Prisma.sql`coalesce(t.id,'untagged') AS key,t.label`;
    const tags =
      groupBy === "source"
        ? Prisma.empty
        : Prisma.sql`
      ${groupBy === "dealTag" ? Prisma.sql`LEFT JOIN deal_tag l ON l.deal_id=c.id` : Prisma.sql`LEFT JOIN contact_tag l ON l.contact_id=c.contact_id`}
        AND l.account_id=${accountId}
       AND EXISTS (SELECT 1 FROM tag visible WHERE visible.account_id=l.account_id AND visible.id=l.tag_id AND visible.deleted_at IS NULL)
      LEFT JOIN tag t ON t.id=l.tag_id AND t.account_id=${accountId}`;
    type Row = OutcomeCounts & { key: string | null; label: string | null };
    try {
      const rows = await bounded(
        (tx) => tx.$queryRaw<Row[]>`
        WITH cohort AS MATERIALIZED (
          SELECT d.id,d.contact_id,d.status,p.source::text AS source
          FROM deal d JOIN contact p ON p.id=d.contact_id AND p.account_id=d.account_id AND p.deleted_at IS NULL
          WHERE d.deleted_at IS NULL AND d.account_id=${accountId}
            AND d.created_at>=${from}::timestamp AND d.created_at<${to}::timestamp
            ${pipelineId ? Prisma.sql`AND d.pipeline_id=${pipelineId}` : Prisma.empty}
        ), segments AS (
          SELECT ${keys},${counts} FROM cohort c ${tags}
          GROUP BY 1,2
        )
        SELECT NULL::text AS key,NULL::text AS label,${counts} FROM cohort
        UNION ALL
        (SELECT * FROM segments ${after ? Prisma.sql`WHERE key>${after}` : Prisma.empty} ORDER BY key LIMIT ${limit})
        ORDER BY key NULLS FIRST`,
      );
      const [summary, ...groups] = rows as [Row, ...Row[]];
      const { created, won, lost, open } = summary;
      const total = { created, won, lost, open };
      return { total, groups: groups.map((g) => ({ ...g, key: g.key! })) };
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async stageTime({ accountId, pipelineId, from, to }: PipelinePeriod) {
    // For each exit, look back to its immediate stage transition, even before
    // the period. Never manufacture a duration across a missing entry.
    type Row = StageDurations & { unmatched: number };
    try {
      const rows = await bounded(
        (tx) => tx.$queryRaw<Row[]>`
        WITH stages AS (
          SELECT id,name,position FROM pipeline_stage
          WHERE account_id=${accountId} AND pipeline_id=${pipelineId} AND kind<>'EXIT' AND deleted_at IS NULL AND EXISTS (SELECT 1 FROM pipeline WHERE id=${pipelineId} AND account_id=${accountId} AND deleted_at IS NULL)
        ), exits AS MATERIALIZED (
          SELECT e.type,s.id AS stage,extract(epoch FROM e.occurred_at-p.occurred_at)::float8 AS seconds
          FROM account_event e
          LEFT JOIN LATERAL (
            SELECT h.occurred_at,CASE h.type WHEN 'deal.stage_moved' THEN h.payload->>'toStageId'
              WHEN 'deal.created' THEN h.payload->>'stageId' WHEN 'deal.reopened' THEN h.payload->>'stageId' END AS stage
            FROM account_event h
            WHERE h.account_id=e.account_id AND h.deal_id=e.deal_id
              AND h.type IN ('deal.created','deal.reopened','deal.stage_moved','deal.won','deal.lost')
              AND h.disposition IS DISTINCT FROM 'quarantined'
              AND (h.occurred_at,coalesce(h.ordinal,0),h.id)<(e.occurred_at,coalesce(e.ordinal,0),e.id)
            ORDER BY h.occurred_at DESC, coalesce(h.ordinal,0) DESC,h.id DESC LIMIT 1
          ) p ON true
          LEFT JOIN stages s ON s.id=p.stage AND (e.type<>'deal.stage_moved' OR e.payload->>'fromStageId'=s.id)
          WHERE e.account_id=${accountId} AND e.pipeline_id=${pipelineId}
            AND e.type IN ('deal.stage_moved','deal.won','deal.lost')
            AND e.disposition IS DISTINCT FROM 'quarantined'
            AND e.occurred_at>=${from}::timestamp AND e.occurred_at<${to}::timestamp
        ), completed AS (
          SELECT stage,count(*)::int AS exits,
            count(*) FILTER(WHERE type='deal.won')::int AS won,
            count(*) FILTER(WHERE type='deal.lost')::int AS lost,
            percentile_cont(0.5) WITHIN GROUP(ORDER BY seconds) AS median,
            percentile_cont(0.9) WITHIN GROUP(ORDER BY seconds) AS p90
          FROM exits GROUP BY stage
        ), pending AS (
          SELECT d.stage_id,count(*)::int AS open,
            percentile_cont(0.5) WITHIN GROUP(ORDER BY extract(epoch FROM (now() AT TIME ZONE 'UTC')-d.stage_entered_at)::float8) AS median,
            extract(epoch FROM (now() AT TIME ZONE 'UTC')-min(d.stage_entered_at))::float8 AS oldest
          FROM deal d JOIN contact c ON c.id=d.contact_id AND c.account_id=d.account_id AND c.deleted_at IS NULL
          WHERE d.deleted_at IS NULL AND d.account_id=${accountId} AND d.pipeline_id=${pipelineId} AND d.status='OPEN'
          GROUP BY d.stage_id
        )
        SELECT s.id AS "stageId",s.name,coalesce(c.exits,0) AS exits,coalesce(c.won,0) AS won,coalesce(c.lost,0) AS lost,
          c.median AS "medianSeconds",c.p90 AS "p90Seconds",
          coalesce(p.open,0) AS open,p.median AS "medianOpenSeconds",p.oldest AS "oldestOpenSeconds",
          (SELECT count(*)::int FROM exits WHERE stage IS NULL) AS unmatched
        FROM stages s LEFT JOIN completed c ON c.stage=s.id LEFT JOIN pending p ON p.stage_id=s.id
        ORDER BY s.position`,
      );
      return {
        stages: rows.map(({ unmatched: _missing, ...s }) => s),
        unmatchedExits: rows[0]?.unmatched ?? 0,
      };
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
}
