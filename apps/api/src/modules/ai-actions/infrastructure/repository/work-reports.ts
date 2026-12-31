import { type PlatformFeature } from "@kacto/shared-types";
import { bounded } from "@core/database/bounded-read";
import { prisma } from "@core/database/prisma/prisma-client";
import { Prisma } from "@generated/prisma/client";
import type {
  AgentQueueRef,
  AgentWorkReportQuery,
  AgentWorkStats,
  TeamWorkQuery,
  TeamWorkStats,
} from "@modules/ai-actions/domain/repository/agent-works-repository.interface";
import { WAITING_STATUSES } from "@modules/ai-actions/domain/value-object/agent-dispatch";
import { OPEN, readableBy, run } from "./work-storage";

// A left join keeps idle agents. Count a non-null work column for the denominator.
const workStats = Prisma.sql`count(status)::int AS total,
          count(*) FILTER (WHERE status = ANY(${[...WAITING_STATUSES]}::text[]))::int AS waiting,
          count(*) FILTER (WHERE status = 'sending')::int AS sending,
          count(*) FILTER (WHERE status = 'delivered')::int AS delivered,
          count(*) FILTER (WHERE status = 'done')::int AS done,
          count(*) FILTER (WHERE confirmed_at IS NOT NULL)::int AS confirmed,
          count(*) FILTER (WHERE status = 'failed')::int AS failed,
          count(*) FILTER (WHERE status = 'no_answer')::int AS "noAnswer",
          count(*) FILTER (WHERE status = 'discarded')::int AS discarded,
          min(created_at) FILTER (WHERE status = ANY(${OPEN}::text[])) AS "oldestOpenAt",
          percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM confirmed_at - created_at)::float8) AS "medianConfirmationSeconds"`;

export function report({
  accountId,
  agentId,
  from,
  to,
  modules,
}: AgentWorkReportQuery): Promise<AgentWorkStats> {
  return run(async () => {
    const rows = await bounded(
      (tx) => tx.$queryRaw<AgentWorkStats[]>`
        SELECT ${workStats}
        FROM agent_work WHERE account_id=${accountId} AND agent_id=${agentId}
          AND created_at >= ${from}::timestamp AND created_at < ${to}::timestamp
          ${modules ? Prisma.sql`AND ${readableBy(modules)}` : Prisma.empty}
          AND EXISTS (SELECT 1 FROM agent a WHERE a.id=agent_work.agent_id AND a.account_id=${accountId} AND a.deleted_at IS NULL)`,
    );
    return rows[0]!;
  });
}

export function teamReport({
  accountId,
  agentIds,
  modules,
  from,
  to,
}: TeamWorkQuery): Promise<TeamWorkStats> {
  return run(async () => {
    type Row = AgentWorkStats & {
      agentId: string | null;
      name: string | null;
      active: boolean | null;
    };
    const rows = await bounded(
      (tx) => tx.$queryRaw<Row[]>`
        WITH visible AS (
          SELECT agent_id,status,created_at,confirmed_at FROM agent_work
          WHERE account_id=${accountId} AND created_at>=${from}::timestamp AND created_at<${to}::timestamp
          ${agentIds ? Prisma.sql`AND agent_id=ANY(${[...agentIds]}::text[])` : Prisma.empty}
          ${modules ? Prisma.sql`AND ${readableBy(modules)}` : Prisma.empty}
        ), roster AS (
          SELECT id,name,active FROM agent WHERE account_id=${accountId} AND deleted_at IS NULL
          ${agentIds ? Prisma.sql`AND id=ANY(${[...agentIds]}::text[])` : Prisma.empty}
        )
        SELECT a.id AS "agentId", a.name, a.active, ${workStats}
        FROM roster a LEFT JOIN visible w ON w.agent_id=a.id
        GROUP BY GROUPING SETS ((a.id,a.name,a.active),())
        ORDER BY a.id NULLS FIRST`,
    );
    const [summary, ...agents] = rows as [Row, ...Row[]];
    const stripIdentity = ({
      agentId: _id,
      name: _name,
      active: _active,
      ...stats
    }: Row) => stats;
    const total = stripIdentity(summary);
    return {
      total,
      agents: agents.map((row) => ({
        ...row,
        agentId: row.agentId!,
        name: row.name!,
        active: row.active!,
      })),
    };
  });
}

export function count({
  accountId,
  agentId,
  modules,
}: AgentQueueRef & { modules?: readonly PlatformFeature[] }): Promise<{
  waiting: number;
  withAgent: number;
}> {
  return run(async () => {
    const [row] = await prisma.$queryRaw<
      { waiting: number; withAgent: number }[]
    >`
        SELECT count(*) FILTER(WHERE status <> 'delivered')::int AS waiting,
               count(*) FILTER(WHERE status = 'delivered')::int AS "withAgent"
        FROM agent_work
        WHERE account_id=${accountId} AND agent_id=${agentId}
          AND status=ANY(${OPEN}::text[])
          ${modules ? Prisma.sql`AND ${readableBy(modules)}` : Prisma.empty}`;
    return row!;
  });
}
