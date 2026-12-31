import type { AiActionVia, AiActionKindOrHandoff } from "@kacto/shared-types";
import type { Prisma } from "@generated/prisma/client";
import {
  appendAccountEvents,
  assigneeTargetOf,
  eventSubjectOf,
} from "@core/database/append-account-event";
import type { HandoffTarget } from "@modules/ai-actions/domain/repository/ai-actions-repository.interface";
import { actionLogFact } from "@modules/ai-actions/domain/value-object/action-log-fact";

export function openTarget(accountId: string, target: HandoffTarget) {
  return {
    account_id: accountId,
    status: "HANDOFF_OPEN" as const,
    ...("chatId" in target
      ? { chat_id: target.chatId }
      : { deal_id: target.dealId }),
  };
}

// The status predicate also protects against a competing closure between pages.
// Only rows that changed generate history, in the same transaction.
export async function assumeBatch(
  tx: Prisma.TransactionClient,
  accountId: string,
  target: HandoffTarget,
  ids: string[],
  userId: string,
  via: AiActionVia,
) {
  const rows = await tx.ai_action.updateManyAndReturn({
    where: { ...openTarget(accountId, target), id: { in: ids } },
    data: {
      status: "HANDOFF_ASSUMED",
      decided_at: new Date(),
      decided_via: via === "whatsapp" ? "WHATSAPP" : "DASHBOARD",
      decided_by_user_id: userId,
    },
    select: {
      id: true,
      agent_id: true,
      kind: true,
      title: true,
      deal_id: true,
      chat_id: true,
      contact_id: true,
      campaign_id: true,
      pipeline_id: true,
    },
  });
  if (!rows.length) return 0;
  const dealIds = [
    ...new Set(rows.flatMap((row) => (row.deal_id ? [row.deal_id] : []))),
  ];
  const deals = dealIds.length
    ? await tx.deal.findMany({
        where: { deleted_at: null, account_id: accountId, id: { in: dealIds } },
        take: dealIds.length,
        select: {
          id: true,
          contact_id: true,
          pipeline_id: true,
          assignee_agent_id: true,
          assignee_user_id: true,
        },
      })
    : [];
  const byId = new Map(deals.map((deal) => [deal.id, deal]));
  const chat =
    "chatId" in target && rows.some((row) => !row.deal_id)
      ? await eventSubjectOf(tx, accountId, target)
      : {};
  await tx.ai_action_event.createMany({
    data: rows.map((row) => ({
      account_id: accountId,
      action_id: row.id,
      type: "assumed",
      detail: { via },
    })),
  });
  await appendAccountEvents(
    tx,
    rows.map((row) => {
      const fact = actionLogFact(
        {
          id: row.id,
          agentId: row.agent_id,
          kind: row.kind as AiActionKindOrHandoff,
          title: row.title,
        },
        { status: "handoff_assumed", decidedVia: via, decidedByUserId: userId },
      );
      if (!fact) throw new Error("Missing handoff event");
      const deal = row.deal_id ? byId.get(row.deal_id) : undefined;
      return {
        accountId,
        contactId: row.contact_id,
        campaignId: row.campaign_id,
        pipelineId: row.pipeline_id,
        chatId: row.chat_id,
        dealId: row.deal_id,
        ...(!row.deal_id
          ? chat
          : deal
            ? {
                contactId: deal.contact_id,
                pipelineId: deal.pipeline_id,
                assignee: assigneeTargetOf(deal),
              }
            : {}),
        ...fact,
      };
    }),
  );
  return rows.length;
}
