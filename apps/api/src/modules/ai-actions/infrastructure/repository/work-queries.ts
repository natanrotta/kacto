import { ofChannels } from "@core/database/event-channels";
import {
  type AccountEventType,
  type AgentAttemptDTO,
  MAX_WORK_EVENTS,
  type AiActionStatus,
  normalizeSeatFeatures,
  type PlatformFeature,
} from "@pingo/shared-types";
import { prisma } from "@core/database/prisma/prisma-client";
import { Prisma } from "@generated/prisma/client";
import type { AccountEventRecord } from "@modules/activity/domain/value-object/event-message";
import { EventReader } from "@modules/activity/domain/value-object/event-reader";
import { AgentWork } from "@modules/ai-actions/domain/entity/agent-work.entity";
import type {
  AgentQueueRef,
  AgentWorkFilter,
} from "@modules/ai-actions/domain/repository/agent-works-repository.interface";
import { type AgentWorkState } from "@modules/ai-actions/domain/value-object/agent-dispatch";
import { labelsOfWorks } from "./agent-work-labels";
import {
  OPEN,
  withEvents,
  type WorkRow,
  deliveryEventId,
  readableBy,
  subjectOf,
  run,
} from "./work-storage";

async function canReadWork(
  { accountId, agentId }: AgentQueueRef,
  workId: string,
  modules: readonly PlatformFeature[],
) {
  const rows = await prisma.$queryRaw<{ id: string }[]>`
      SELECT id FROM agent_work WHERE account_id=${accountId} AND agent_id=${agentId}
        AND id=${workId} AND ${readableBy(modules)}`;
  return rows.length > 0;
}

export function list(
  { accountId, agentId }: AgentQueueRef,
  { open, cursor, limit, modules }: AgentWorkFilter,
): Promise<{ items: AgentWork[]; hasMore: boolean }> {
  return run(async () => {
    const readable =
      modules &&
      (await prisma.$queryRaw<{ id: string }[]>`
          SELECT id FROM agent_work
          WHERE account_id = ${accountId} AND agent_id = ${agentId}
            AND ${readableBy(modules)}
            ${open === undefined ? Prisma.empty : Prisma.sql`AND (status = ANY(${OPEN}::text[])) = ${open}`}
            ${cursor ? Prisma.sql`AND (created_at, id) < (${cursor.createdAt}::timestamp, ${cursor.id})` : Prisma.empty}
          ORDER BY created_at DESC, id DESC
          LIMIT ${limit + 1}`);
    const rows = await prisma.agent_work.findMany({
      where: {
        account_id: accountId,
        agent_id: agentId,
        ...(readable && { id: { in: readable.map(({ id }) => id) } }),
        ...(open !== undefined && {
          status: open ? { in: OPEN } : { notIn: OPEN },
        }),
        ...(cursor && {
          OR: [
            { created_at: { lt: cursor.createdAt } },
            { created_at: cursor.createdAt, id: { lt: cursor.id } },
          ],
        }),
      },
      include: withEvents,
      orderBy: [{ created_at: "desc" }, { id: "desc" }],
      take: limit + 1,
    });
    return {
      items: await toEntities(accountId, rows.slice(0, limit), modules),
      hasMore: rows.length > limit,
    };
  });
}

export function findById(
  { accountId, agentId }: AgentQueueRef,
  id: string,
  modules?: readonly PlatformFeature[],
): Promise<AgentWork | null> {
  return run(async () => {
    const row = await prisma.agent_work.findFirst({
      where: { id, account_id: accountId, agent_id: agentId },
      include: withEvents,
    });
    const [work] = row ? await toEntities(accountId, [row], modules) : [];
    return work ?? null;
  });
}

/** During retries the current attempt lives on the delivery. Read just
 *  those counters for this page, never the body or the destination. */
async function pendingAttempts(accountId: string, rows: WorkRow[]) {
  const sending = rows.filter((row) => row.status === "sending");
  if (!sending.length) return null;
  const deliveries = await prisma.webhook_delivery.findMany({
    where: {
      agent: { account_id: accountId },
      agent_id: sending[0]!.agent_id,
      event_id: { in: sending.map(deliveryEventId) },
      status: "PENDING",
    },
    select: {
      event_id: true,
      attempts: true,
      next_attempt_at: true,
      last_error: true,
    },
  });
  return new Map(deliveries.map((delivery) => [delivery.event_id!, delivery]));
}

async function toEntities(
  accountId: string,
  rows: WorkRow[],
  modules?: readonly PlatformFeature[],
): Promise<AgentWork[]> {
  const [labels, pending] = await Promise.all([
    labelsOfWorks(accountId, rows.map(subjectOf), modules),
    pendingAttempts(accountId, rows),
  ]);
  const reader = modules && new EventReader(modules);
  return rows.map((row) => {
    const attempt = pending?.get(deliveryEventId(row));
    return new AgentWork({
      id: row.id,
      subject: subjectOf(row),
      label: labels.get(row.subject_id) ?? null,
      state: row.status as AgentWorkState,
      events: row.events
        .map(({ event }) => ({
          id: event.id,
          type: event.type as AccountEventType,
          payload: event.payload as unknown as AccountEventRecord["payload"],
          occurredAt: event.occurred_at,
        }))
        .filter((event) => !reader || reader.reads(event))
        .map(({ payload: _, ...event }) => event),
      eventTypes: (row.event_types as AccountEventType[]).filter(
        (type) => !reader || reader.types.includes(type),
      ),
      eventCount: row.event_count,
      dueAt: attempt?.next_attempt_at ?? row.due_at,
      attempts: attempt?.attempts ?? row.attempts,
      error: attempt?.attempts ? attempt.last_error : row.error,
      summary: row.summary,
      actions: row.actions.map(({ status, ...action }) => ({
        ...action,
        status: status.toLowerCase() as AiActionStatus,
      })),
      createdAt: row.created_at,
      deliveredAt: row.delivered_at,
      finishedAt: row.finished_at,
      confirmedAt: row.confirmed_at,
      via: row.via as "pull" | "webhook" | null,
      requiresConfirmation: row.requires_confirmation,
    });
  });
}

export function eventIds(
  { accountId, agentId }: AgentQueueRef,
  id: string,
): Promise<string[]> {
  return run(async () => {
    const rows = await prisma.agent_work_event.findMany({
      where: {
        work_id: id,
        work: { account_id: accountId, agent_id: agentId },
      },
      select: { event_id: true },
      orderBy: [{ event: { seq: "asc" } }, { event: { ordinal: "asc" } }],
      take: MAX_WORK_EVENTS,
    });
    return rows.map((row) => row.event_id);
  });
}

export function eventPage(
  { accountId, agentId }: AgentQueueRef,
  workId: string,
  after: number,
  limit: number,
  modules?: readonly PlatformFeature[],
) {
  return run(async () => {
    const work = await prisma.agent_work.findFirst({
      where: {
        id: workId,
        account_id: accountId,
        agent_id: agentId,
        agent: { deleted_at: null },
        account: { deleted_at: null },
      },
      select: {
        event_count: true,
        subject_type: true,
        _count: { select: { events: true } },
        account: { select: { features: { select: { key: true } } } },
      },
    });
    if (!work) return null;
    const enabled = normalizeSeatFeatures(
      work.account.features.map((f) => f.key),
    );
    const reader = new EventReader(
      enabled.filter((key) => !modules || modules.includes(key)),
    );
    // Apply scope BEFORE LIMIT. Otherwise an inaccessible page can hide
    // accessible rows that come after it.
    const rows = await prisma.$queryRaw<
      {
        id: string;
        seq: number;
        visible: number;
        routing: import("@pingo/shared-types").WorkRouting | null;
      }[]
    >`
        SELECT e.id, e.seq, (count(*) OVER ())::int AS visible,
          CASE WHEN d.event_id IS NOT NULL THEN jsonb_build_object(
            'reason',d.reason,'mode',d.mode,'revision',d.revision,'selected',coalesce(d.owner=${agentId},false),
            'role',(SELECT candidate->>'role' FROM jsonb_array_elements(d.detail->'candidates') candidate
                     WHERE candidate->>'agentId'=${agentId} LIMIT 1)
          ) END AS routing
        FROM agent_work_event we
        JOIN account_event e ON e.id=we.event_id
        LEFT JOIN operation_decision d ON d.event_id=e.id AND d.account_id=e.account_id
        WHERE we.work_id=${workId} AND e.account_id=${accountId}
          AND e.seq > ${after} AND e.type = ANY(${[...reader.types]}::text[])
          AND e.disposition IS DISTINCT FROM 'quarantined' AND ${ofChannels(reader.channels)}
        ORDER BY e.seq LIMIT ${limit + 1}`;
    const missing =
      work.subject_type === "action"
        ? 0
        : Math.max(0, work.event_count - work._count.events);
    return {
      ...(rows.slice(0, limit).some((row) => row.routing) && {
        routing: Object.fromEntries(
          rows
            .slice(0, limit)
            .flatMap((row) => (row.routing ? [[row.id, row.routing]] : [])),
        ),
      }),
      ids: rows.slice(0, limit).map((row) => row.id),
      nextAfter: rows.length > limit ? rows[limit - 1]!.seq : null,
      incomplete: missing > 0,
      remaining: (rows[0]?.visible ?? 0) + missing,
    };
  });
}

export function executions(
  { accountId, agentId }: AgentQueueRef,
  workId: string,
  limit: number,
  cursor?: { at: Date; id: string },
  modules?: readonly PlatformFeature[],
) {
  return run(async () => {
    if (
      modules &&
      !(await canReadWork({ accountId, agentId }, workId, modules))
    )
      return null;
    const work = await prisma.agent_work.findFirst({
      where: {
        id: workId,
        account_id: accountId,
        agent_id: agentId,
        agent: { deleted_at: null },
      },
      select: {
        actions: {
          where: {
            account_id: accountId,
            agent_id: agentId,
            ...(cursor && {
              OR: [
                { created_at: { gt: cursor.at } },
                { created_at: cursor.at, id: { gt: cursor.id } },
              ],
            }),
          },
          select: { id: true, title: true, status: true, created_at: true },
          orderBy: [{ created_at: "asc" }, { id: "asc" }],
          take: limit,
        },
      },
    });
    return (
      work?.actions.map((row) => ({
        id: row.id,
        title: row.title,
        status: row.status.toLowerCase() as AiActionStatus,
        createdAt: row.created_at.toISOString(),
      })) ?? null
    );
  });
}

export function attempts(
  { accountId, agentId }: AgentQueueRef,
  workId: string,
  limit: number,
  cursor?: { at: Date; id: string },
  modules?: readonly PlatformFeature[],
) {
  return run(async () => {
    if (
      modules &&
      !(await canReadWork({ accountId, agentId }, workId, modules))
    )
      return null;
    const work = await prisma.agent_work.findFirst({
      where: {
        id: workId,
        account_id: accountId,
        agent_id: agentId,
        agent: { deleted_at: null },
      },
      select: { id: true, subject_type: true, subject_id: true },
    });
    if (!work) return null;
    const rows = await prisma.delivery_attempt.findMany({
      where: {
        account_id: accountId,
        destination_id: agentId,
        AND: [
          {
            OR: [
              { destination: "agent", event_id: deliveryEventId(work) },
              { destination: "pull", event_id: workId },
            ],
          },
          ...(cursor
            ? [
                {
                  OR: [
                    { started_at: { lt: cursor.at } },
                    { started_at: cursor.at, id: { lt: cursor.id } },
                  ],
                },
              ]
            : []),
        ],
      },
      orderBy: [{ started_at: "desc" }, { id: "desc" }],
      take: limit,
    });
    return rows.map((r): AgentAttemptDTO => ({
      id: r.id,
      via: r.destination === "pull" ? "pull" : "webhook",
      attempt: r.attempt,
      outcome: r.outcome as AgentAttemptDTO["outcome"],
      httpCode: r.http_code,
      error: r.error,
      startedAt: r.started_at.toISOString(),
      finishedAt: r.finished_at?.toISOString() ?? null,
      nextAt: r.next_at?.toISOString() ?? null,
    }));
  });
}
