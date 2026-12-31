import { prisma } from "@core/database/prisma/prisma-client";
import type { Prisma } from "@generated/prisma/client";
import type { Reservation } from "@core/database/reserve-operation";
import { AI_ACTION_KINDS, type OperationDecision } from "@kacto/shared-types";
import { ForbiddenError } from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";
import type { OperationCheck } from "../../domain/provider/agent-work-gateway.interface";
import { currentOperation } from "./operation-revision";

function deny(): never {
  throw new ForbiddenError(
    "Routing decision expired or insufficient authority. Refresh context.",
    undefined,
    ErrorCodes.AGENT_NOT_ASSIGNEE,
  );
}
export async function checkOperation(
  input: OperationCheck,
  db: Prisma.TransactionClient = prisma,
) {
  await authorizedContext(input, db);
}

// Scope at this instant only. A write always validates again inside its own flow.
export async function authorizedContext(
  input: OperationCheck,
  db: Prisma.TransactionClient = prisma,
) {
  const { accountId, agentId, workId, chatId, dealId, kind } = input;
  const { config } = await currentOperation(accountId, db);
  const customerAction = AI_ACTION_KINDS.some(
    (a) => a.key === kind && a.group === "conversations",
  );
  if (!workId) {
    if (
      config.mode === "active" &&
      (chatId ||
        dealId ||
        customerAction ||
        input.contactId ||
        config.rules.some((r) => r.agentId === agentId))
    )
      deny();
    return;
  }
  const work = await db.agent_work.findFirst({
    where: { account_id: accountId, id: workId, agent_id: agentId },
    select: {
      status: true,
      agent: {
        select: {
          active: true,
          deleted_at: true,
          queue_paused_at: true,
          updated_at: true,
        },
      },
      expires_at: true,
      events: {
        orderBy: { event: { seq: "desc" } },
        where: {
          event: { account_id: accountId, operation_decision: { isNot: null } },
        },
        take: 1,
        select: {
          event: { select: { ordinal: true, operation_decision: true } },
        },
      },
    },
  });
  if (!work) deny();
  const row = work.events[0]?.event.operation_decision;
  if (!row && config.mode === "active") {
    if (
      chatId ||
      dealId ||
      customerAction ||
      input.contactId ||
      config.rules.some((r) => r.agentId === agentId)
    )
      deny();
    return;
  }
  if (!row || (config.mode !== "active" && row.mode !== "active")) return;
  if (
    !work.agent.active ||
    work.agent.deleted_at ||
    work.agent.queue_paused_at ||
    work.agent.updated_at > row.created_at ||
    row.account_id !== accountId ||
    row.revision !== config.revision ||
    row.mode !== config.mode
  )
    deny();
  if (
    !input.approved &&
    work.status !== "sending" &&
    !(
      work.status === "delivered" &&
      work.expires_at &&
      work.expires_at > new Date()
    )
  )
    deny();
  const d = row.detail as unknown as OperationDecision & {
    reservation: Reservation | null;
  };
  const target = d.reservation;
  if (!target) deny();
  const role = d.candidates.find((x) => x.agentId === agentId)?.role;
  if (!role || role === "observer" || (role === "owner" && d.owner !== agentId))
    deny();
  if (role === "collaborator" && (kind !== "deal_note" || !dealId)) deny();
  // A routed work must not be used to administer an account, modify a batch or start a broadcast.
  if (!chatId && !dealId && !input.contactId) deny();
  if (chatId && chatId !== target.chatId) deny();
  if (input.contactId && input.contactId !== d.context.contactId) deny();
  // A campaign interaction can enrich that contact. It grants no authority over a sale or a channel.
  if (
    d.context.event.startsWith("email.") &&
    (!input.contactId ||
      dealId ||
      !["edit_contact", "fill_contact_fields", "apply_tag"].includes(kind))
  )
    deny();
  if (target.chatId) {
    // An inbound event may already have arrived before the first reservation was made.
    const ordinal = work.events[0]?.event.ordinal;
    if (
      d.context.chatId &&
      ordinal != null &&
      (await db.account_event.findFirst({
        where: {
          account_id: accountId,
          chat_id: target.chatId,
          type: "chat.message_received",
          ordinal: { gt: ordinal },
        },
        select: { id: true },
      }))
    )
      deny();
    const chat = await db.chat.findFirst({
      where: { id: target.chatId, account_id: accountId, deleted_at: null },
      select: { routing_version: true, assignee_agent_id: true },
    });
    if (
      !chat ||
      chat.routing_version !== target.chatVersion ||
      chat.assignee_agent_id !== d.owner
    )
      deny();
  }
  const boundDeal = d.context.dealId;
  if (boundDeal && dealId && boundDeal !== dealId) deny();
  if (boundDeal || dealId) {
    const deal = await db.deal.findFirst({
      where: {
        deleted_at: null,
        id: boundDeal ?? dealId!,
        account_id: accountId,
      },
      select: {
        assignee_agent_id: true,
        routing_version: true,
        contact_id: true,
      },
    });
    if (!deal || deal.assignee_agent_id !== agentId) deny();
    if (boundDeal && deal.routing_version !== target.dealVersion) deny();
    if (!boundDeal) {
      if (!d.context.contactId || d.context.contactId !== deal.contact_id)
        deny();
      const related = await db.deal.findMany({
        where: {
          deleted_at: null,
          account_id: accountId,
          contact_id: deal.contact_id,
          status: "OPEN",
        },
        select: { id: true },
        take: 2,
      });
      if (related.length !== 1 || related[0]?.id !== dealId) deny();
    }
  }
  if (customerAction) {
    if (!chatId || !target.chatId) deny();
  }
  return d.context;
}
