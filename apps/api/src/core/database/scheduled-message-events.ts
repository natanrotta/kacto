import type { AccountEventPayloads } from "@pingo/shared-types";
import type { Prisma } from "@generated/prisma/client";
import type { ChangeOrigin } from "@modules/activity/domain/value-object/actor";
import { appendAccountEvents, assigneeTargetOf } from "./append-account-event";

type Fact =
  | { type: "scheduled_message.sent"; messageId: string }
  | { type: "scheduled_message.failed"; reason: string }
  | {
      type: "scheduled_message.canceled";
      reason: AccountEventPayloads["scheduled_message.canceled"]["reason"];
    };

const TIMELINE = {
  "scheduled_message.sent": "message_sent",
  "scheduled_message.failed": "message_failed",
  "scheduled_message.canceled": "message_canceled",
} as const;

/**
 * What became of scheduled messages, in the transaction that settles them: in
 * the account's log and in the action of the agent that scheduled them. The
 * answer of the person cancels in the database, and tells the same there
 * (`cancel_scheduled_on_reply`).
 */
export async function tellScheduledMessages(
  tx: Prisma.TransactionClient,
  accounts: string | string[],
  ids: string[],
  fact: Fact,
  origin: ChangeOrigin | Map<string, ChangeOrigin>,
): Promise<void> {
  if (ids.length === 0) return;
  const scope = Array.isArray(accounts) ? { in: accounts } : accounts;
  const rows = await tx.scheduled_message.findMany({
    where: { id: { in: ids }, account_id: scope },
    include: {
      agent: { select: { id: true, name: true } },
      chat: {
        select: {
          type: true,
          is_group: true,
          contact_id: true,
          assignee_user_id: true,
          assignee_agent_id: true,
        },
      },
    },
  });
  const { type, ...outcome } = fact;
  await appendAccountEvents(
    tx,
    rows.map((row) => ({
      accountId: row.account_id,
      type,
      chatId: row.chat_id,
      contactId: row.chat.contact_id,
      assignee: assigneeTargetOf(row.chat),
      origin: {
        ...(origin instanceof Map ? origin.get(row.account_id)! : origin),
        ...(row.ai_action_id && { aiActionId: row.ai_action_id }),
      },
      payload: {
        channel: row.chat.type,
        chatId: row.chat_id,
        deviceId: row.device_id,
        isGroup: row.chat.is_group,
        scheduledMessageId: row.id,
        scheduledAt: row.scheduled_at.toISOString(),
        author: row.agent
          ? { type: "agent", ...row.agent }
          : { type: "user", id: row.created_by_user_id },
        ...outcome,
      },
      // The fact and its payload were paired by who called.
    })) as Parameters<typeof appendAccountEvents>[1],
  );
  const actionIds = rows.flatMap(({ ai_action_id }) => ai_action_id ?? []);
  if (actionIds.length === 0) return;
  const actions = await tx.ai_action.findMany({
    where: { id: { in: actionIds }, account_id: scope },
    select: { id: true, account_id: true },
  });
  await tx.ai_action_event.createMany({
    data: actions.map(({ id, account_id }) => ({
      account_id,
      action_id: id,
      type: TIMELINE[type],
      ...("reason" in fact && { detail: { reason: fact.reason } }),
    })),
  });
}
