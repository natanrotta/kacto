import type { OperationConfig, OperationDecision } from "@kacto/shared-types";
import type { Prisma } from "@generated/prisma/client";
import type {
  RoutingBatch,
  GatheredWork,
} from "@modules/webhooks/domain/repository/account-event-relay-repository.interface";
import { SYSTEM_ORIGIN } from "@modules/activity/domain/value-object/actor";
import { assignedPayload } from "@modules/activity/domain/value-object/assignment";
import { appendAccountEvents } from "./append-account-event";
import { assigneeSnapshot } from "./release-work";

type Tx = Prisma.TransactionClient;
export type Reservation = {
  chatVersion?: number;
  dealVersion?: number;
  chatId?: string;
};
// A tie does not grant authority. Remember the versions seen before review so
// even a reassignment followed by a release invalidates the original choice.
async function reviewSnapshot(
  tx: Tx,
  accountId: string,
  d: OperationDecision,
  config: OperationConfig,
): Promise<Reservation> {
  const c = d.context;
  const snapshot: Reservation = {};
  if (c.dealId) {
    const deal = await tx.deal.findFirst({
      where: { deleted_at: null, id: c.dealId, account_id: accountId },
      select: { routing_version: true },
    });
    snapshot.dealVersion = deal?.routing_version;
  }
  const linked =
    c.contactId &&
    c.assignedAgent &&
    d.candidates.some(
      (x) =>
        d.finalists?.includes(x.agentId) &&
        x.rule !== null &&
        config.rules[x.rule]?.transferChat,
    );
  if (c.chatId || linked) {
    const chats = await tx.chat.findMany({
      where: {
        account_id: accountId,
        deleted_at: null,
        ...(c.chatId
          ? { id: c.chatId }
          : {
              contact_id: c.contactId,
              assignee_agent_id: c.assignedAgent,
              is_group: false,
            }),
      },
      select: { id: true, routing_version: true },
      take: 2,
    });
    if (chats.length === 1) {
      snapshot.chatId = chats[0]!.id;
      snapshot.chatVersion = chats[0]!.routing_version;
    }
  }
  return snapshot;
}

export async function reserve(
  tx: Tx,
  accountId: string,
  d: OperationDecision,
  review?: Reservation,
): Promise<Reservation | null> {
  const c = d.context,
    agentId = d.owner!;
  const expected = c.assignedAgent ?? null;
  const to = { type: "agent" as const, agentId };
  const assignment = async () =>
    assignedPayload(
      null,
      await assigneeSnapshot(tx, accountId, to),
      await assigneeSnapshot(
        tx,
        accountId,
        expected ? { type: "agent", agentId: expected } : null,
      ),
    );
  let chatId = c.chatId;
  if (d.transferChat) {
    if (!c.contactId || !expected) return null;
    const chats = await tx.chat.findMany({
      where: {
        account_id: accountId,
        contact_id: c.contactId,
        deleted_at: null,
        is_group: false,
        assignee_agent_id: expected,
      },
      select: { id: true },
      take: 2,
    });
    if (chats.length !== 1) return null;
    chatId = chats[0]!.id;
  }
  const fence: Reservation = {};
  // Lock both sides before changing either. A human or a newer movement wins.
  if (chatId)
    await tx.$queryRaw`SELECT id FROM chat WHERE account_id=${accountId} AND id=${chatId} FOR UPDATE`;
  if (c.dealId)
    await tx.$queryRaw`SELECT id FROM deal WHERE deleted_at IS NULL AND account_id=${accountId} AND id=${c.dealId} FOR UPDATE`;
  const chat = chatId
    ? await tx.chat.findFirst({
        where: { account_id: accountId, id: chatId, deleted_at: null },
        select: {
          id: true,
          device_id: true,
          type: true,
          is_group: true,
          contact_id: true,
          assignee_agent_id: true,
          assignee_user_id: true,
          routing_version: true,
        },
      })
    : null;
  const deal = c.dealId
    ? await tx.deal.findFirst({
        where: { deleted_at: null, account_id: accountId, id: c.dealId },
        select: {
          id: true,
          pipeline_id: true,
          stage_id: true,
          contact_id: true,
          assignee_agent_id: true,
          assignee_user_id: true,
          routing_version: true,
        },
      })
    : null;
  for (const row of [chat, deal]) {
    if (
      row &&
      (row.assignee_user_id ||
        (row.assignee_agent_id !== expected &&
          row.assignee_agent_id !== agentId) ||
        (c.contactId && row.contact_id !== c.contactId))
    )
      return null;
  }
  if (
    (chatId && !chat) ||
    (c.dealId && !deal) ||
    (deal && c.stageId && deal.stage_id !== c.stageId) ||
    (deal && c.pipelineId && deal.pipeline_id !== c.pipelineId) ||
    (review &&
      chat &&
      (review.chatId !== chat.id ||
        review.chatVersion !== chat.routing_version)) ||
    (review && deal && review.dealVersion !== deal.routing_version)
  )
    return null;
  if (chat) {
    fence.chatId = chat.id;
    fence.chatVersion = chat.routing_version;
    if (chat.assignee_agent_id !== agentId) {
      await tx.chat.update({
        where: { id: chat.id, account_id: accountId },
        data: { assignee_agent_id: agentId },
      });
      await tx.$executeRaw`SELECT live_event(${accountId}, 'chat.updated', ${chat.device_id}, ${chat.id}, NULL)`;
      await appendAccountEvents(tx, {
        accountId,
        type: "chat.assigned",
        chatId: chat.id,
        contactId: chat.contact_id,
        assignee: to,
        origin: SYSTEM_ORIGIN,
        payload: {
          ...(await assignment()),
          channel: chat.type,
          chatId: chat.id,
          deviceId: chat.device_id,
          isGroup: chat.is_group,
        },
      });
      fence.chatVersion++;
    }
  }
  if (deal) {
    fence.dealVersion = deal.routing_version;
    if (deal.assignee_agent_id !== agentId) {
      await tx.deal.update({
        where: { deleted_at: null, id: deal.id, account_id: accountId },
        data: { assignee_agent_id: agentId },
      });
      await appendAccountEvents(tx, {
        accountId,
        type: "deal.assigned",
        dealId: deal.id,
        pipelineId: deal.pipeline_id,
        contactId: deal.contact_id,
        assignee: to,
        origin: SYSTEM_ORIGIN,
        payload: await assignment(),
      });
      fence.dealVersion++;
    }
  }
  return fence;
}

export async function recordRouting(
  tx: Tx,
  accountId: string,
  { config, decisions }: RoutingBatch,
  works: GatheredWork[],
) {
  if (!decisions.length) return works;
  const invalid = new Set<string>(),
    rows: Prisma.operation_decisionCreateManyInput[] = [];
  for (const d of decisions) {
    let reservation: Reservation | null = {};
    if (config.mode === "active" && d.owner) {
      reservation = await reserve(tx, accountId, d);
      if (!reservation) {
        d.reason = "changed";
        d.owner = null;
        invalid.add(d.eventId);
      }
    }
    const review =
      config.mode === "active" && d.reason === "tie"
        ? await reviewSnapshot(tx, accountId, d, config)
        : undefined;
    rows.push({
      event_id: d.eventId,
      account_id: accountId,
      revision: config.revision,
      mode: config.mode,
      owner: d.owner,
      reason: d.reason,
      detail: JSON.parse(JSON.stringify({ ...d, reservation, review })),
    });
  }
  await tx.operation_decision.createMany({ data: rows });
  if (!invalid.size) return works;
  const types = new Map(decisions.map((d) => [d.eventId, d.context.event]));
  return works.flatMap((w) => {
    const eventIds = w.eventIds.filter((id) => !invalid.has(id));
    if (!eventIds.length) return [];
    return [
      {
        ...w,
        eventIds,
        eventTypes: w.eventTypes.filter(
          (t) =>
            !decisions.some((d) => d.context.event === t) ||
            eventIds.some((id) => types.get(id) === t),
        ),
      },
    ];
  });
}
