import {
  type AccountEventType,
  type AgentQueueMessage,
  type AgentWorkStop,
  normalizeSeatFeatures,
  type PlatformFeature,
} from "@pingo/shared-types";
import { hasModules } from "@core/database/account-features";
import { dropAgentDeliveries, queueAgentDelivery } from "./agent-deliveries";
import { prisma } from "@core/database/prisma/prisma-client";
import { Prisma } from "@generated/prisma/client";
import { RESENDABLE } from "@modules/ai-actions/domain/entity/agent-work.entity";
import type {
  AgentQueueRef,
  WorkOutcome,
} from "@modules/ai-actions/domain/repository/agent-works-repository.interface";
import {
  type AgentQueueState,
  BRAKE_WINDOW_MS,
  type DispatchPlan,
  OUT_STATUSES,
  WAITING_STATUSES,
  type WaitingWork,
  workLine,
} from "@modules/ai-actions/domain/value-object/agent-dispatch";
import { ConflictError } from "@shared/error";
import { MAX_TAKES, readableBy, subjectOf, run } from "./work-storage";
/** Read at a time: more than goes at once, so what cannot go now does not hide
 *  what can. */
const DUE_LIMIT = 100;

/** The agent will not hear of its chats that wait in these devices (`works`:
 *  `agent_id`, `device_id`): they were told to nobody, so they are told again,
 *  now by the URL of the device. Locked in the order of their ids, as every
 *  write of several chats. */
export const untellWaiting = (works: Prisma.Sql): Prisma.Sql => Prisma.sql`
  UPDATE chat SET announced_at = NULL
  FROM (
    SELECT c.id FROM chat c
    WHERE c.announced_at IS NOT NULL
      AND (c.assignee_agent_id, c.device_id) IN (${works})
    ORDER BY c.id FOR UPDATE) untold
  WHERE chat.id = untold.id`;

/** What the agent may end: what it has or had, and what went back to the
 *  queue because it took too long. */
const mayFinish = ({ status, via }: { status: string; via: string | null }) =>
  ["sending", "delivered", "no_answer", "failed"].includes(status) ||
  (status === "queued" && via === "pull");

/** Another work of the subject got there first (`agent_work_out_key`). */
async function unlessTaken(give: () => Promise<boolean>): Promise<boolean> {
  try {
    return await run(give);
  } catch (error) {
    if (error instanceof ConflictError) return false;
    throw error;
  }
}

export function addAnswer(
  { accountId, agentId }: AgentQueueRef,
  actionId: string,
): Promise<boolean> {
  return run(async () => {
    const { count } = await prisma.agent_work.createMany({
      data: {
        account_id: accountId,
        agent_id: agentId,
        subject_type: "action",
        subject_id: actionId,
        status: "queued",
        event_count: 1,
        event_types: ["action.decided"],
        due_at: new Date(),
      },
      // `agent_work_action_key`.
      skipDuplicates: true,
    });
    return count > 0;
  });
}

export function state(
  { accountId, agentId }: AgentQueueRef,
  now: Date,
  reader?: readonly PlatformFeature[],
): Promise<AgentQueueState | null> {
  return run(async () => {
    const agent = await prisma.agent.findFirst({
      where: {
        id: agentId,
        account_id: accountId,
        active: true,
        deleted_at: null,
        queue_paused_at: null,
        account: hasModules("AI_ACTIONS", "MCP"),
      },
      select: {
        account: { select: { features: { select: { key: true } } } },
      },
    });
    if (!agent) return null;
    const modules =
      reader ??
      normalizeSeatFeatures(agent.account.features.map(({ key }) => key));
    const mine = Prisma.sql`account_id = ${accountId} AND agent_id = ${agentId}`;
    const waiting = Prisma.sql`status IN ('gathering', 'held', 'queued')`;
    const [due, [next], occupied] = await Promise.all([
      prisma.$queryRaw<
        {
          id: string;
          subject_type: string;
          subject_id: string;
          status: string;
          event_count: number;
          event_types: AccountEventType[];
        }[]
      >`
          SELECT id, subject_type, subject_id, status, event_count, event_types
          FROM agent_work
          WHERE ${mine} AND ${waiting} AND due_at <= ${now}
            AND ${readableBy(modules)}
            AND NOT EXISTS (
              SELECT 1 FROM agent_work busy
              WHERE busy.agent_id = agent_work.agent_id
                AND busy.account_id = agent_work.account_id
                AND busy.subject_type = agent_work.subject_type
                AND busy.subject_id = agent_work.subject_id
                AND busy.status IN ('sending', 'delivered')
            )
          ORDER BY (status = 'queued') DESC, due_at, id
          LIMIT ${DUE_LIMIT}`,
      prisma.$queryRaw<{ due_at: Date | null }[]>`
          SELECT min(due_at) AS due_at FROM agent_work
          WHERE ${mine} AND ${waiting} AND due_at > ${now}
            AND ${readableBy(modules)}`,
      prisma.agent_work.count({
        where: {
          account_id: accountId,
          agent_id: agentId,
          status: { in: [...OUT_STATUSES] },
          subject_type: { not: "action" },
        },
      }),
    ]);
    const given =
      due.length === 0
        ? []
        : await prisma.$queryRaw<
            {
              subject_type: string;
              subject_id: string;
              event_types: AccountEventType[];
              sent_at: Date;
            }[]
          >`
              SELECT subject_type, subject_id, event_types, sent_at
              FROM agent_work
              WHERE ${mine}
                AND sent_at > ${new Date(now.getTime() - BRAKE_WINDOW_MS)}
                AND (subject_type = 'batch' OR (subject_type, subject_id) IN (
                  SELECT * FROM unnest(
                    ${due.map((row) => row.subject_type)}::text[],
                    ${due.map((row) => row.subject_id)}::text[])))`;
    return {
      modules,
      due: due.map((row) => ({
        id: row.id,
        subject: subjectOf(row),
        isClosed: row.status === "queued",
        eventCount: row.event_count,
        eventTypes: row.event_types,
      })),
      nextDueAt: next?.due_at ?? null,
      occupied,
      given: given.map((row) => ({
        subject: subjectOf(row),
        eventTypes: row.event_types,
        at: row.sent_at,
      })),
    };
  });
}

export async function hold(
  queue: AgentQueueRef,
  held: DispatchPlan["hold"],
): Promise<void> {
  if (!held.length) return;
  // One decision per work in the dispatch page. A new event invalidates
  // the decision even when it arrives while this update waits on the row.
  await run(async () => {
    await prisma.$executeRaw`
      WITH decisions AS (
        SELECT * FROM unnest(
          ${held.map(({ work }) => work.id)}::text[],
          ${held.map(({ work }) => work.eventCount)}::int[],
          ${held.map(({ until }) => until.toISOString())}::text[]
        ) AS decision(id, event_count, until_at)
      ), locked AS (
        SELECT w.id, d.until_at FROM agent_work w
        JOIN decisions d ON d.id=w.id AND d.event_count=w.event_count
        WHERE w.agent_id=${queue.agentId} AND w.account_id=${queue.accountId}
          AND w.status IN ('gathering', 'held')
        ORDER BY w.id FOR UPDATE OF w
      )
      UPDATE agent_work w SET status='held', due_at=l.until_at::timestamp,
        error=${"loop" satisfies AgentWorkStop}, updated_at=now()
      FROM locked l WHERE w.id=l.id`;
  });
}

/** Only as it was read: an event that came meanwhile is in none of its
 *  copies, and would be lost. */
function asRead(
  { accountId, agentId }: AgentQueueRef,
  { id, eventCount }: WaitingWork,
): Prisma.agent_workWhereInput {
  return {
    id,
    account_id: accountId,
    agent_id: agentId,
    status: { in: [...WAITING_STATUSES] },
    event_count: eventCount,
  };
}

export function send(
  queue: AgentQueueRef,
  work: WaitingWork,
  message: AgentQueueMessage,
): Promise<boolean> {
  return unlessTaken(() =>
    prisma.$transaction(async (tx) => {
      const dispatchId = crypto.randomUUID();
      const [reserved] = await tx.agent_work.updateManyAndReturn({
        select: { attempts: true, cycle: true },
        where: { ...asRead(queue, work), attempts: { lt: MAX_TAKES } },
        data: {
          status: "sending",
          via: "webhook",
          dispatch_id: dispatchId,
          sent_at: new Date(),
          expires_at: null,
          error: null,
        },
      });
      if (!reserved) return false;
      await queueAgentDelivery(tx, {
        ...reserved,
        dispatchId,
        agentId: queue.agentId,
        line: workLine(work.subject),
        eventId: message.eventId,
        type: message.type,
        body: message,
      });
      return true;
    }),
  );
}

export function take(
  queue: AgentQueueRef,
  work: WaitingWork,
  expiresAt: Date,
): Promise<boolean> {
  return unlessTaken(async () => {
    const now = new Date();
    const { count } = await prisma.agent_work.updateMany({
      where: { ...asRead(queue, work), attempts: { lt: MAX_TAKES } },
      data: {
        status: "delivered",
        via: "pull",
        sent_at: now,
        delivered_at: now,
        expires_at: expiresAt,
        attempts: { increment: 1 },
        error: null,
      },
    });
    return count > 0;
  });
}

export function settle(
  { accountId, agentId }: AgentQueueRef,
  id: string,
  outcome: WorkOutcome,
  attempts: number,
  {
    cycle,
    gone,
    max,
    dispatchId,
  }: { cycle: number; dispatchId: string | null; gone: boolean; max: number },
): Promise<boolean | "gone" | "failures"> {
  const now = new Date();
  const data: Prisma.agent_workUpdateManyMutationInput =
    outcome.state === "done"
      ? { delivered_at: now, finished_at: now }
      : outcome.state === "delivered"
        ? { delivered_at: now, expires_at: outcome.expiresAt }
        : outcome.state === "failed"
          ? { finished_at: now, error: outcome.error }
          : { due_at: now };
  return run(() =>
    prisma.$transaction(async (tx) => {
      const { count } = await tx.agent_work.updateMany({
        where: {
          id,
          account_id: accountId,
          agent_id: agentId,
          status: "sending",
          cycle,
          dispatch_id: dispatchId,
          attempts: { lte: attempts },
        },
        data:
          outcome.state === "queued" && attempts >= MAX_TAKES
            ? {
                status: "failed",
                attempts,
                error: "never_finished",
                finished_at: now,
              }
            : { ...data, status: outcome.state, attempts },
      });
      if (!count) return false;
      const where = { id: agentId, account_id: accountId, deleted_at: null };
      if (outcome.state === "failed") {
        await tx.agent.updateMany({
          where,
          data: { dead_in_a_row: { increment: 1 } },
        });
        const reason = gone ? "gone" : "failures";
        const paused = await tx.agent.updateMany({
          where: {
            ...where,
            queue_paused_at: null,
            ...(!gone && { dead_in_a_row: { gte: max } }),
          },
          data: { queue_paused_at: now, queue_pause_reason: reason },
        });
        if (paused.count) return reason;
      } else if (outcome.state !== "queued") {
        await tx.agent.updateMany({
          where: { ...where, dead_in_a_row: { gt: 0 } },
          data: { dead_in_a_row: 0 },
        });
      }
      return true;
    }),
  );
}

export function finish(
  { accountId, agentId }: AgentQueueRef,
  id: string,
  summary: string | null,
): Promise<boolean> {
  return run(() =>
    prisma.$transaction(async (tx) => {
      // Locked: the line of the webhook may be settling it right now.
      const [row] = await tx.$queryRaw<
        {
          status: string;
          via: string | null;
          summary: string | null;
          confirmed_at: Date | null;
          subject_type: string;
          subject_id: string;
        }[]
      >`
          SELECT status, via, summary, confirmed_at, subject_type, subject_id FROM agent_work
          WHERE id = ${id} AND account_id = ${accountId}
            AND agent_id = ${agentId}
          FOR UPDATE`;
      if (!row) return false;
      const where = { id, account_id: accountId, agent_id: agentId };
      if (row.status === "done") {
        // Done when its URL accepted it: only what it did is missing.
        if (row.confirmed_at && (!summary || row.summary)) return false;
        await tx.agent_work.updateMany({
          where,
          data: {
            confirmed_at: row.confirmed_at ?? new Date(),
            summary: row.summary ?? summary,
          },
        });
        return true;
      }
      if (!mayFinish(row)) return false;
      await tx.agent_work.updateMany({
        where,
        data: {
          status: "done",
          confirmed_at: new Date(),
          finished_at: new Date(),
          summary,
          error: null,
        },
      });
      // Accepted, and answered before it was saved so: it must not go again.
      if (row.status === "sending") {
        await dropAgentDeliveries(tx, agentId, workLine(subjectOf(row)));
      }
      return true;
    }),
  );
}

export function resend(
  { accountId, agentId }: AgentQueueRef,
  id: string,
): Promise<boolean> {
  return run(async () => {
    const { count } = await prisma.agent_work.updateMany({
      where: {
        id,
        account_id: accountId,
        agent_id: agentId,
        status: { in: [...RESENDABLE] },
      },
      data: {
        status: "queued",
        due_at: new Date(),
        attempts: 0,
        cycle: { increment: 1 },
        error: null,
        delivered_at: null,
        expires_at: null,
        confirmed_at: null,
        requires_confirmation: null,
        finished_at: null,
      },
    });
    return count > 0;
  });
}
