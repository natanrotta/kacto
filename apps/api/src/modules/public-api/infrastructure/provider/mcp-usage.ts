import { prisma } from "@core/database/prisma/prisma-client";
import { bounded } from "@core/database/bounded-read";
import { Prisma } from "@generated/prisma/client";
import { agentWorkNotFound } from "@modules/ai-actions/application/use-case/works/agent-work-errors";
import { ConflictError } from "@shared/error";
import type { McpIdentity } from "./mcp-handler";
import { workScope } from "./mcp-work";
import type { UsageCommand } from "../../application/service/work-efficiency-tools";

// Approximate the text exchanged at the MCP boundary. This is not a billing counter.
const estimated = (value: unknown) =>
  Math.ceil((JSON.stringify(value)?.length ?? 0) / 4);
export async function measureCall(
  identity: McpIdentity,
  workId: string,
  name: string,
  args: unknown,
  content: unknown,
  error: boolean,
) {
  await prisma.$executeRaw`
 INSERT INTO agent_work_usage(work_id,source,key,input_tokens,output_tokens,errors)
 SELECT w.id,'mcp',${name},${estimated(args)},${estimated(content)},${error ? 1 : 0}
 FROM agent_work w WHERE w.id=${workId} AND ${workScope(identity)}
 ON CONFLICT(work_id,source,key) DO UPDATE SET
  calls=agent_work_usage.calls+1,errors=agent_work_usage.errors+excluded.errors,
  input_tokens=agent_work_usage.input_tokens+excluded.input_tokens,
  output_tokens=agent_work_usage.output_tokens+excluded.output_tokens`;
}
const rollup = Prisma.sql`
 LEFT JOIN LATERAL (
  SELECT coalesce(sum(calls) FILTER(WHERE source='mcp'),0)::float8 AS calls,
    coalesce(sum(errors),0)::float8 AS errors,
    coalesce(sum(input_tokens+output_tokens) FILTER(WHERE source='mcp'),0)::float8 AS estimated,
    sum(input_tokens) FILTER(WHERE source='reported')::float8 AS inputs,
    sum(output_tokens) FILTER(WHERE source='reported')::float8 AS outputs
  FROM agent_work_usage WHERE work_id=w.id
 ) u ON true
 LEFT JOIN LATERAL (
  SELECT count(*) FILTER(WHERE status='EXECUTED')::int AS executed,
    count(*) FILTER(WHERE status IN ('FAILED','BLOCKED','UNCONFIRMED','EXPIRED'))::int AS problems,
    count(*) FILTER(WHERE status IN ('APPROVED','EXECUTING','PENDING','HANDOFF_OPEN','HANDOFF_ASSUMED'))::int AS pending
  FROM ai_action WHERE account_id=w.account_id AND agent_id=w.agent_id AND work_id=w.id
 ) a ON true`;
const confirmationMs = Prisma.sql`round(extract(epoch from w.confirmed_at-w.created_at)*1000)::float8`;
const issues = Prisma.sql`(w.status IN ('no_answer','failed','held') OR a.problems>0 OR u.errors>0 OR (w.status='delivered' AND w.expires_at<=now()))`;

export async function workUsage(identity: McpIdentity, command: UsageCommand) {
  const scope = workScope(identity, command.type === "report");
  if (command.type === "record") {
    const { workId, requestId, inputTokens, outputTokens } = command;
    // Immutable per model request, including concurrent retries.
    const [receipt] = await prisma.$queryRaw<{ same: boolean }[]>`
    INSERT INTO agent_work_usage(work_id,source,key,input_tokens,output_tokens)
    SELECT w.id,'reported',${requestId},${inputTokens},${outputTokens} FROM agent_work w
    WHERE w.id=${workId} AND ${scope}
    ON CONFLICT(work_id,source,key) DO UPDATE SET key=excluded.key
    RETURNING input_tokens=${inputTokens} AND output_tokens=${outputTokens} AS same`;
    if (!receipt) throw agentWorkNotFound();
    if (!receipt.same)
      throw new ConflictError("requestId already has different token counts");
    return { workId, recorded: true };
  }
  if (command.type === "evaluate") {
    const [row] = await prisma.$queryRaw<Record<string, unknown>[]>`
    SELECT w.id AS "workId",w.status,w.attempts,w.confirmed_at IS NOT NULL AS confirmed,
     ${confirmationMs} AS "timeToConfirmationMs",
     jsonb_build_object('executed',a.executed,'problems',a.problems,'pending',a.pending) AS actions,
     jsonb_build_object('calls',u.calls,'errors',u.errors,'estimatedTokens',u.estimated) AS mcp,
     CASE WHEN u.inputs IS NOT NULL THEN jsonb_build_object('inputTokens',u.inputs,'outputTokens',u.outputs,'totalTokens',u.inputs+u.outputs) END AS reported,
     coalesce(${issues},false) AS "needsReview",
     array_remove(ARRAY[
       CASE WHEN w.status IN ('no_answer','failed','held') THEN w.status END,
       CASE WHEN w.status='delivered' AND w.expires_at<=now() THEN 'reservation_expired' END,
       CASE WHEN w.attempts>1 THEN 'retried' END,
       CASE WHEN a.problems>0 THEN 'action_problem' END,
       CASE WHEN a.pending>0 THEN 'action_pending' END,
       CASE WHEN u.errors>0 THEN 'mcp_error' END,
       CASE WHEN w.status='done' AND w.confirmed_at IS NULL THEN 'no_confirmation' END
     ],NULL) AS signals
    FROM agent_work w ${rollup} WHERE w.id=${command.workId} AND ${scope}`;
    if (!row) throw agentWorkNotFound();
    return row;
  }
  const { from, to, agentId } = command;
  const agents = await bounded(
    (tx) => tx.$queryRaw`
 SELECT w.agent_id AS "agentId", ag.name, count(*)::int AS works,
 count(w.confirmed_at)::int AS confirmed,
 count(*) FILTER(WHERE w.attempts>1)::int AS retried,
 count(*) FILTER(WHERE ${issues})::int AS "needsReview",
 count(*) FILTER(WHERE w.status='done' AND w.confirmed_at IS NULL)::int AS "doneWithoutConfirmation",
 percentile_cont(0.5) WITHIN GROUP (ORDER BY ${confirmationMs}) AS "medianConfirmationMs",
 sum(a.executed)::float8 AS "executedActions",sum(a.problems)::float8 AS "actionProblems",
 sum(u.calls) AS "mcpCalls",sum(u.errors) AS "mcpErrors",sum(u.estimated) AS "estimatedMcpTokens",
 count(u.inputs)::int AS "worksWithReportedUsage",
 sum(u.inputs+u.outputs) AS "reportedTokens",avg(u.inputs+u.outputs) AS "meanTokensPerReportedWork"
 FROM agent_work w JOIN agent ag ON ag.account_id=w.account_id AND ag.id=w.agent_id
 ${rollup}
 WHERE ${scope} AND w.created_at >= ${new Date(from)} AND w.created_at < ${new Date(to)}
 ${agentId ? Prisma.sql`AND w.agent_id=${agentId}` : Prisma.empty}
 GROUP BY w.agent_id,ag.name ORDER BY count(*) DESC,w.agent_id`,
  );
  return { from, to, agents };
}
