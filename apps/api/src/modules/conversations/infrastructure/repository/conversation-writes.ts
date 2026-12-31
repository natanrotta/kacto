import {
  appendAccountEvents,
  assigneeTargetOf,
} from "@core/database/append-account-event";
import { prisma } from "@core/database/prisma/prisma-client";
import { NOT_A_CARRIER, notACarrier } from "@core/database/reaction-carrier";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { type ChangeOrigin } from "@modules/activity/domain/value-object/actor";
import { type LockedChat, notOfNotifier } from "./conversation-records";

/** Independent from channel windows, read markers, routing and send eligibility. */
export async function setService(
  accountId: string,
  chatId: string,
  userId: string,
  closed: boolean,
) {
  try {
    return await prisma.$transaction(async (tx) => {
      const [chat] = await tx.$queryRaw<
        { service_closed: boolean; device_id: string }[]
      >`
   SELECT c.service_closed,c.device_id FROM chat c JOIN device d ON d.id=c.device_id AND d.account_id=c.account_id
   WHERE c.account_id=${accountId} AND c.id=${chatId} AND c.deleted_at IS NULL AND d.deleted_at IS NULL AND NOT d.is_notifier FOR UPDATE OF c`;
      if (!chat) return false;
      if (chat.service_closed === closed) return true;
      await tx.$executeRaw`UPDATE chat SET service_closed=${closed} WHERE account_id=${accountId} AND id=${chatId}`;
      const event = {
        kind: "service",
        from: closed ? "open" : "closed",
        to: closed ? "closed" : "open",
      };
      await tx.$executeRaw`INSERT INTO chat_history_pending(account_id,device_id,chat_id,actor_id,kind,change)
   VALUES(${accountId},${chat.device_id},${chatId},${userId},'event',${JSON.stringify(event)}::jsonb)`;
      return true;
    });
  } catch (e) {
    throw mapPrismaError(e);
  }
}

export async function deleteChat(
  accountId: string,
  chatId: string,
  now: Date,
  origin: ChangeOrigin,
): Promise<boolean> {
  try {
    return await prisma.$transaction(async (tx) => {
      // The chat first: a message's save takes it too (`message_sync_chat`),
      // so one that lands meanwhile is either seen here or waits for us.
      const [chat] = await tx.$queryRaw<
        (LockedChat & { has_newer: boolean; is_told: boolean })[]
      >`
          SELECT COALESCE(last_message_at > ${now}::timestamp, false) AS has_newer,
                 (deleted_at IS NULL ${notOfNotifier("chat")}) AS is_told,
                 id, device_id, type::text AS type, is_group, contact_id,
                 assignee_user_id, assignee_agent_id
          FROM chat WHERE id = ${chatId} AND account_id = ${accountId}
          FOR UPDATE`;
      if (!chat) return false;
      // A message newer than the request wins: the chat stays.
      if (chat.has_newer) return true;
      // The trigger `chat_live` tells the dashboard, once it is deleted.
      await tx.$executeRaw`
          UPDATE chat SET
            deleted_at = COALESCE(deleted_at, ${now}::timestamp),
            waiting_since = NULL
          WHERE id = ${chatId}`;
      // Deleting is final: what the person sends afterwards is dropped
      // (`inbound_dropped`), and a conversation a user starts is a new chat.
      // Read only in Kacto CRM: no receipt goes to the person (`readReceiptTargetInternal`
      // reads the rows of one mark, by its time).
      await tx.message.updateMany({
        where: {
          chat_id: chatId,
          type: "INBOUND",
          read_at: null,
          ...NOT_A_CARRIER,
        },
        data: { read_at: now },
      });
      if (chat.is_told)
        await appendAccountEvents(tx, {
          accountId,
          type: "chat.deleted",
          chatId,
          contactId: chat.contact_id,
          assignee: assigneeTargetOf(chat),
          origin,
          payload: {
            chatId,
            channel: chat.type,
            deviceId: chat.device_id,
            isGroup: chat.is_group,
          },
        });
      return true;
    });
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function deleteForMe(
  accountId: string,
  deviceId: string,
  id: string,
  now: Date,
): Promise<"deleted" | "already" | "missing"> {
  try {
    const deleted = await prisma.$executeRaw`
        WITH original AS MATERIALIZED (
          SELECT id,account_id,content,
            (type='OUTBOUND' AND source='dashboard' AND status='FAILED' AND wa_message_id IS NULL
             AND content_type='text' AND NOT has_media AND raw IS NULL AND attempts=0) AS recoverable
          FROM message WHERE id=${id} AND account_id=${accountId}
            AND device_id=${deviceId} AND deleted_at IS NULL AND ${notACarrier("message")}
          FOR UPDATE
        ), archived AS (
          INSERT INTO archived_local_message(id,account_id,content,deleted_at)
          SELECT id,account_id,content,${now} FROM original WHERE recoverable
        )
        UPDATE message m SET
          content = '{}', content_type = 'system', has_media = false,
          media_mime_type = NULL, media_size = NULL, raw = NULL,
          outgoing=CASE WHEN o.recoverable THEN NULL ELSE m.outgoing END,
          deleted_at = ${now}, deleted_scope = 'ME'
        FROM original o WHERE m.id=o.id AND m.account_id=o.account_id`;
    if (deleted > 0) return "deleted";
    const found = await prisma.message.count({
      where: {
        id,
        account_id: accountId,
        device_id: deviceId,
        ...NOT_A_CARRIER,
      },
    });
    return found > 0 ? "already" : "missing";
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function markChatRead(
  accountId: string,
  deviceId: string,
  chatId: string,
  now: Date,
): Promise<number> {
  try {
    return await prisma.$transaction(async (tx) => {
      // The trigger changes the chat for each message: first the chat, in
      // the order the connector's saves take them.
      await tx.$executeRaw`SELECT 1 FROM chat
          WHERE id = ${chatId} AND account_id = ${accountId}
            AND device_id = ${deviceId}
          FOR UPDATE`;
      const { count } = await tx.message.updateMany({
        where: {
          account_id: accountId,
          device_id: deviceId,
          chat_id: chatId,
          type: "INBOUND",
          read_at: null,
          // A reaction is nothing to read.
          ...NOT_A_CARRIER,
        },
        data: { read_at: now },
      });
      return count;
    });
  } catch (error) {
    throw mapPrismaError(error);
  }
}
