import { isDeepStrictEqual } from "node:util";
import { lockMember } from "@core/database/active-member";
import {
  appendAccountEvents,
  assigneeTargetOf,
} from "@core/database/append-account-event";
import { assigneeSnapshot, releaseChats } from "@core/database/release-work";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { Prisma } from "@generated/prisma/client";
import {
  agentOrigin,
  type AssigneeTarget,
  type ChangeOrigin,
} from "@modules/activity/domain/value-object/actor";
import { assignedPayload } from "@modules/activity/domain/value-object/assignment";
import type {
  ChatClaim,
  SetAssigneeResult,
} from "@modules/conversations/domain/repository/conversations-repository.interface";
import { type LockedChat } from "./conversation-records";

export async function setAssignee(
  accountId: string,
  chatId: string,
  assignee: AssigneeTarget,
  origin: ChangeOrigin,
): Promise<SetAssigneeResult> {
  try {
    return await prisma.$transaction(async (tx) => {
      if (
        assignee?.type === "user" &&
        !(await lockMember(tx, accountId, assignee.userId))
      )
        return "assignee_not_found";
      const chat = await lockAssignee(tx, accountId, chatId);
      if (!chat) return "chat_not_found";
      if (!isDeepStrictEqual(assigneeTargetOf(chat), assignee))
        await writeAssignee(tx, accountId, chat, assignee, origin);
      return "set";
    });
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function claimChatForAgent(
  accountId: string,
  chatId: string,
  agentId: string,
): Promise<ChatClaim> {
  try {
    return await prisma.$transaction(async (tx) => {
      const chat = await lockAssignee(tx, accountId, chatId);
      if (!chat) return "chat_not_found";
      if (chat.assignee_agent_id === agentId) return "own";
      if (assigneeTargetOf(chat)) return "taken";
      await writeAssignee(
        tx,
        accountId,
        chat,
        { type: "agent", agentId },
        agentOrigin(agentId),
      );
      return "claimed";
    });
  } catch (error) {
    throw mapPrismaError(error);
  }
}

/** The live chat and who has it, locked until the assignee is written. */
async function lockAssignee(
  tx: Prisma.TransactionClient,
  accountId: string,
  chatId: string,
): Promise<LockedChat | undefined> {
  const [chat] = await tx.$queryRaw<LockedChat[]>`
      SELECT id, device_id, type::text AS type, is_group, contact_id,
             assignee_user_id, assignee_agent_id
      FROM chat
      WHERE id = ${chatId} AND account_id = ${accountId}
        AND deleted_at IS NULL
      FOR UPDATE`;
  return chat;
}

async function writeAssignee(
  tx: Prisma.TransactionClient,
  accountId: string,
  chat: LockedChat,
  to: AssigneeTarget,
  origin: ChangeOrigin,
): Promise<void> {
  await tx.$executeRaw`
      UPDATE chat SET
        assignee_user_id = ${to?.type === "user" ? to.userId : null},
        assignee_agent_id = ${to?.type === "agent" ? to.agentId : null},
        updated_at = now()
      WHERE id = ${chat.id} AND account_id = ${accountId}`;
  // `chat_live` does not watch these columns: the open inbox is told here.
  await tx.$executeRaw`
      SELECT live_event(${accountId}, 'chat.updated', ${chat.device_id}, ${chat.id}, NULL)`;
  await appendAccountEvents(tx, {
    accountId,
    type: "chat.assigned",
    chatId: chat.id,
    contactId: chat.contact_id,
    assignee: to,
    origin,
    payload: {
      ...assignedPayload(
        origin.actor,
        await assigneeSnapshot(tx, accountId, to),
        await assigneeSnapshot(tx, accountId, assigneeTargetOf(chat)),
      ),
      channel: chat.type,
      chatId: chat.id,
      deviceId: chat.device_id,
      isGroup: chat.is_group,
    },
  });
}

export async function releaseAgentChats(
  accountId: string,
  agentId: string,
  origin: ChangeOrigin,
): Promise<number> {
  try {
    return await prisma.$transaction((tx) =>
      releaseChats(tx, accountId, { type: "agent", agentId }, origin),
    );
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function countChatsByAgent(
  accountId: string,
): Promise<Map<string, number>> {
  try {
    const rows = await prisma.$queryRaw<{ agent_id: string; chats: number }[]>`
        SELECT assignee_agent_id AS agent_id, count(*)::int AS chats FROM chat
        WHERE account_id = ${accountId} AND assignee_agent_id IS NOT NULL
          AND deleted_at IS NULL
        GROUP BY assignee_agent_id`;
    return new Map(rows.map((row) => [row.agent_id, row.chats]));
  } catch (error) {
    throw mapPrismaError(error);
  }
}
