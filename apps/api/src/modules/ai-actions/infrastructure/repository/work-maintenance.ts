import { type AgentWorkStop } from "@pingo/shared-types";
import { dropAgentDeliveries } from "./agent-deliveries";
import { prisma } from "@core/database/prisma/prisma-client";
import { Prisma } from "@generated/prisma/client";
import { NO_URL } from "@modules/ai-actions/domain/provider/agent-work-line.interface";
import type {
  AgentQueueRef,
  UnsettledWork,
} from "@modules/ai-actions/domain/repository/agent-works-repository.interface";
import { WAITING_STATUSES } from "@modules/ai-actions/domain/value-object/agent-dispatch";
import { MAX_TAKES, TOO_OLD_MS, run } from "./work-storage";
import { untellWaiting } from "./work-dispatch";

export async function discard(
  { accountId, agentId }: AgentQueueRef,
  why: AgentWorkStop,
): Promise<void> {
  await run(() =>
    prisma.$transaction(async (tx) => {
      const discarded = await tx.agent_work.updateManyAndReturn({
        where: {
          account_id: accountId,
          agent_id: agentId,
          status: { in: [...WAITING_STATUSES, "sending"] },
        },
        data: { status: "discarded", finished_at: new Date(), error: why },
        select: { subject_type: true, subject_id: true },
      });
      const deviceIds = discarded.flatMap((work) =>
        work.subject_type === "device" ? [work.subject_id] : [],
      );
      if (deviceIds.length > 0) {
        await tx.$executeRaw(
          untellWaiting(
            Prisma.sql`SELECT ${agentId}, unnest(${deviceIds}::text[])`,
          ),
        );
      }
      await dropAgentDeliveries(tx, agentId);
    }),
  );
}

export async function expire(now: Date, queue?: AgentQueueRef): Promise<void> {
  const mine = queue
    ? Prisma.sql`AND account_id = ${queue.accountId} AND agent_id = ${queue.agentId}`
    : Prisma.empty;
  await run(
    () => prisma.$executeRaw`
        UPDATE agent_work SET
          status = CASE WHEN status='queued' THEN 'failed' WHEN via = 'webhook' THEN 'no_answer'
                        WHEN attempts >= ${MAX_TAKES} THEN 'failed'
                        ELSE 'queued' END,
          error = CASE WHEN (status='queued' OR via = 'pull') AND attempts >= ${MAX_TAKES}
                       THEN 'never_finished' END,
          finished_at = CASE WHEN via = 'webhook' OR attempts >= ${MAX_TAKES}
                             THEN ${now}::timestamp END,
          due_at = CASE WHEN via = 'pull' THEN ${now}::timestamp ELSE due_at END,
          updated_at = ${now}
        WHERE ((status = 'delivered' AND expires_at <= ${now}) OR (status='queued' AND attempts>=${MAX_TAKES})) ${mine}`,
  );
}

export async function discardStale(now: Date): Promise<void> {
  const old = new Date(now.getTime() - TOO_OLD_MS);
  await run(
    () => prisma.$executeRaw`
        WITH gone AS (
          UPDATE agent_work w SET status = 'discarded', finished_at = ${now},
            updated_at = ${now},
            error = CASE
              WHEN NOT g.active OR g.deleted_at IS NOT NULL THEN 'agent_off'
              WHEN g.queue_paused_at IS NOT NULL THEN 'paused'
              WHEN on_now.modules < 2 THEN 'module_off'
              ELSE 'too_old' END
          FROM agent g
          JOIN account a ON a.id = g.account_id
          CROSS JOIN LATERAL (
            SELECT count(*) AS modules FROM account_feature f
            WHERE f.account_id = g.account_id AND f.key IN ('AI_ACTIONS', 'MCP')
              AND a.deleted_at IS NULL) AS on_now
          WHERE g.id = w.agent_id
            AND w.status IN ('gathering', 'held', 'queued', 'sending')
            AND w.due_at <= ${now}
            AND (NOT g.active OR g.deleted_at IS NOT NULL
              OR g.queue_paused_at IS NOT NULL OR on_now.modules < 2
              OR w.due_at <= ${old})
          RETURNING w.agent_id, w.subject_type, w.subject_id,
            CASE WHEN w.subject_type = 'action' THEN w.subject_id || ':decided'
                 ELSE w.id END AS event_id),
        untold AS (${untellWaiting(Prisma.sql`
          SELECT agent_id, subject_id FROM gone WHERE subject_type = 'device'`)})
        DELETE FROM webhook_delivery d USING gone
        WHERE d.agent_id = gone.agent_id AND d.event_id = gone.event_id
          AND d.status = 'PENDING'`,
  );
}

export function listUnsettled(
  before: Date,
  limit: number,
  afterId?: string,
): Promise<UnsettledWork[]> {
  return run(async () => {
    const rows = await prisma.$queryRaw<
      {
        account_id: string;
        agent_id: string;
        id: string;
        cycle: number;
        dispatch_id: string | null;
        attempts: number | null;
        status: string | null;
        last_status_code: number | null;
        last_error: string | null;
      }[]
    >`
        SELECT w.account_id, w.agent_id, w.id,w.cycle,w.dispatch_id, GREATEST(d.attempts, prior.attempt,w.attempts) AS attempts,
          COALESCE(d.status::text,CASE WHEN prior.outcome='accepted' THEN 'DELIVERED' ELSE prior.outcome END) AS status,
          coalesce(d.last_status_code,prior.http_code) AS last_status_code,
          COALESCE(d.last_error, prior.error,prior.outcome) AS last_error
        FROM agent_work w
        LEFT JOIN LATERAL (
          SELECT * FROM webhook_delivery
          WHERE agent_id = w.agent_id AND cycle=w.cycle AND dispatch_id IS NOT DISTINCT FROM w.dispatch_id
            AND event_id = CASE WHEN w.subject_type = 'action' THEN w.subject_id || ':decided' ELSE w.id END
          ORDER BY updated_at DESC LIMIT 1) d ON true
        LEFT JOIN LATERAL (
          SELECT attempt, outcome,http_code,error FROM delivery_attempt
          WHERE account_id = w.account_id AND destination_id = w.agent_id
            AND destination = 'agent' AND (cycle=w.cycle OR cycle IS NULL) AND (attempt>0 OR outcome='expired')
            AND event_id = CASE WHEN w.subject_type = 'action' THEN w.subject_id || ':decided' ELSE w.id END
            AND started_at >= w.sent_at AND d.id IS NULL
          ORDER BY attempt DESC,started_at DESC,id DESC LIMIT 1) prior ON true
        WHERE w.status = 'sending' AND w.sent_at <= ${before} AND w.id > ${afterId ?? ""}
          AND (d.id IS NULL
            OR (d.status <> 'PENDING' AND d.updated_at <= ${before}))
        ORDER BY w.id LIMIT ${limit}`;
    return rows.map((row) => ({
      accountId: row.account_id,
      agentId: row.agent_id,
      workId: row.id,
      cycle: row.cycle,
      dispatchId: row.dispatch_id,
      attempts: row.attempts ?? 0,
      failure:
        row.status === "DELIVERED"
          ? null
          : {
              // With no delivery at all nothing was tried: it waits again.
              error: row.status ? (row.last_error ?? "http_error") : NO_URL,
              statusCode: row.last_status_code,
            },
    }));
  });
}

export function withWork(
  now: Date,
  limit: number,
  after?: AgentQueueRef,
): Promise<AgentQueueRef[]> {
  return run(async () => {
    const rows = await prisma.$queryRaw<
      { account_id: string; agent_id: string }[]
    >`
        SELECT DISTINCT w.account_id, w.agent_id
        FROM agent_work w JOIN agent g ON g.id = w.agent_id
        WHERE w.status IN ('gathering', 'held', 'queued') AND w.due_at <= ${now}
          AND g.response_webhook_url IS NOT NULL
          AND (w.account_id,w.agent_id)>(${after?.accountId ?? ""},${after?.agentId ?? ""})
        ORDER BY w.account_id,w.agent_id LIMIT ${limit}`;
    return rows.map((row) => ({
      accountId: row.account_id,
      agentId: row.agent_id,
    }));
  });
}
