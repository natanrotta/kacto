import type {
  OperationDecision,
  OperationConfig,
  AccountEventType,
  AgentEventType,
} from "@kacto/shared-types";
import { reserve, type Reservation } from "@core/database/reserve-operation";
import { gatherAgentWork } from "@core/database/gather-agent-work";
import type { Prisma } from "@generated/prisma/client";
import { ConflictError } from "@shared/error";
import { PrismaAgentsRepository } from "./prisma-agents.repository";
export async function resolveTie(
  tx: Prisma.TransactionClient,
  accountId: string,
  config: OperationConfig,
  eventId: string,
  agentId: string,
  readable: readonly AccountEventType[],
  channels: string[],
  by: string,
) {
  const row = await tx.operation_decision.findFirst({
    where: {
      account_id: accountId,
      event_id: eventId,
      revision: config.revision,
      mode: "active",
      reason: "tie",
    },
    include: { event: true },
  });
  if (
    !row ||
    config.mode !== "active" ||
    !readable.some((t) => t === row.event.type)
  )
    throw new ConflictError("Review expired");
  const d = row.detail as unknown as OperationDecision & {
    review?: Reservation;
  };
  if (!d.review) throw new ConflictError("Review expired");
  if (
    d.context.event.startsWith("chat.") &&
    (!d.context.channel || !channels.includes(d.context.channel))
  )
    throw new ConflictError("Channel unavailable");
  const owners = d.candidates.filter((x) => x.role === "owner");
  const agent = await new PrismaAgentsRepository().findById(accountId, agentId);
  if (
    !agent?.isWokenBy(
      d.context.event as AgentEventType,
      row.event.occurred_at,
    ) ||
    !d.finalists?.includes(agentId) ||
    !owners.some((c) => c.agentId === agentId)
  )
    throw new ConflictError("Not eligible");
  const { chatId, dealId, contactId } = d.context;
  const subjectId = chatId ?? dealId ?? contactId;
  if (
    !subjectId ||
    (await tx.account_event.findFirst({
      where: {
        account_id: accountId,
        ...(chatId
          ? { chat_id: chatId }
          : dealId
            ? { deal_id: dealId }
            : { contact_id: contactId }),
        type: chatId
          ? { in: [row.event.type, "chat.message_received"] }
          : row.event.type,
        ordinal: { gt: row.event.ordinal ?? 0n },
      },
    }))
  )
    throw new ConflictError("Context changed");
  const rule = owners.find((c) => c.agentId === agentId)?.rule;
  const reviewed = {
    ...d,
    owner: agentId,
    reason: "reviewed" as const,
    transferChat: rule != null && config.rules[rule]?.transferChat,
  };
  const reservation = await reserve(tx, accountId, reviewed, d.review);
  if (!reservation) throw new ConflictError("Responsibility changed");
  const saved = await tx.operation_decision.updateMany({
    where: { account_id: accountId, event_id: eventId, reason: "tie" },
    data: {
      owner: agentId,
      reason: "reviewed",
      detail: JSON.parse(
        JSON.stringify({
          ...reviewed,
          reservation,
          reviewedBy: by,
          originalReason: "tie",
        }),
      ),
    },
  });
  if (!saved.count) throw new ConflictError("Already reviewed");
  await gatherAgentWork(tx, accountId, [
    {
      agentId,
      subjectId,
      subjectType: chatId ? "chat" : dealId ? "deal" : "contact",
      eventIds: [eventId],
      eventTypes: [d.context.event],
      dueAt: new Date(),
      gatherUntil: new Date(),
    },
  ]);
  return { eventId, agentId };
}
