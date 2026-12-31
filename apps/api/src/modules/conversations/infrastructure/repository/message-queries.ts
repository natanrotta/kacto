import { inOrderOf } from "@shared/util/in-order-of";
import { bounded } from "@core/database/bounded-read";
import {
  type AgentRefDTO,
  type DeviceType,
  type MediaStatus,
  type MessageStatus,
  type StoredContent,
} from "@kacto/shared-types";
import { CHAT_PERSON, personOf } from "@core/database/chat-person";
import { prisma } from "@core/database/prisma/prisma-client";
import {
  NOT_A_CARRIER,
  TIMELINE_MESSAGES,
  INBOX_MESSAGES,
  notACarrier,
  shownType,
} from "@core/database/reaction-carrier";
import { pageReactions, reactionKey } from "./conversation-reactions";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { Prisma } from "@generated/prisma/client";
import {
  ChatMessage,
  type MessageReaction,
} from "@modules/conversations/domain/entity/chat-message.entity";
import type {
  ListMessagesFilter,
  MessageAudience,
  SearchMessagesFilter,
} from "@modules/conversations/domain/repository/conversations-repository.interface";
import type { ReadReceiptTarget } from "@modules/conversations/domain/provider/channel.interface";
import { readMessageError } from "@modules/conversations/domain/value-object/message-error";
import { parseJson } from "@shared/util/parse-json";
import {
  WITHOUT_RAW,
  WITH_JID,
  type MessageRow,
  deletedScopeOf,
  notOfNotifier,
} from "./conversation-records";

export function toMessage(
  row: MessageRow,
  reactions: Map<string, MessageReaction[]>,
  agents: Map<string, AgentRefDTO>,
): ChatMessage {
  return new ChatMessage({
    id: row.id,
    deviceId: row.device_id,
    chatId: row.chat_id,
    chatJid: row.chat.jid,
    waMessageId: row.wa_message_id,
    senderName: row.sender_name,
    senderJid: row.member_jid,
    senderPhone: row.member_phone,
    fromMe: row.type !== "INBOUND",
    // The CHECK of the table refuses the one that is missing here.
    status: row.status as MessageStatus | null,
    type: shownType(row.content_type),
    hasMedia: row.has_media,
    content: parseJson<StoredContent>(row.content),
    source: row.source,
    sentAt: row.occurred_at,
    deliveredAt: row.delivered_at,
    readAt: row.read_at,
    playedAt: row.played_at,
    failedAt: row.failed_at,
    error: readMessageError(row),
    editedAt: row.edited_at,
    deletedAt: row.deleted_at,
    deletedScope: deletedScopeOf(row.deleted_scope),
    reactions:
      (row.wa_message_id !== null &&
        reactions.get(reactionKey(row.chat_id, row.wa_message_id))) ||
      [],
    // The file of a deleted message is gone, or about to be.
    media: row.media_status && {
      id: row.id,
      status: (row.deleted_at
        ? "unavailable"
        : row.media_status.toLowerCase()) as MediaStatus,
    },
    sentByAgent:
      (row.sent_by_agent_id !== null && agents.get(row.sent_by_agent_id)) ||
      null,
  });
}

/** The agents that sent these messages, in one read. A deleted one too: its
 *  message keeps its name and colour. */
async function sendingAgents(
  accountId: string,
  rows: MessageRow[],
): Promise<Map<string, AgentRefDTO>> {
  const ids = [...new Set(rows.flatMap((row) => row.sent_by_agent_id ?? []))];
  if (ids.length === 0) return new Map();
  const agents = await prisma.agent.findMany({
    where: { account_id: accountId, id: { in: ids } },
    select: { id: true, name: true, color: true },
  });
  return new Map(agents.map((agent) => [agent.id, agent]));
}

/**
 * The messages with their reactions, read for the whole page at once. A
 * reaction is a `reaction` row that names the provider's id of its message,
 * and not our row: it can come before the message. What a message shows is
 * the newest row of each person (ours, the member of a group, or the person
 * of the chat), unless that one removed it; one that Kacto CRM sends counts
 * once the channel took it. As `shownReaction`
 * (`core/database/save-message-reaction`) and the connector decide.
 */
async function toMessages(
  accountId: string,
  rows: MessageRow[],
): Promise<ChatMessage[]> {
  const reactions = await pageReactions(accountId, rows);
  const agents = await sendingAgents(accountId, rows);
  return rows.map((row) => toMessage(row, reactions, agents));
}

const visibility = (audience: MessageAudience = "external") => {
  if (audience === "crm") return TIMELINE_MESSAGES;
  if (audience === "dashboard") return INBOX_MESSAGES;
  return NOT_A_CARRIER;
};

export async function findMessage(
  accountId: string,
  deviceId: string,
  id: string,
  audience: MessageAudience = "external",
): Promise<ChatMessage | null> {
  const [message] = await findMessagesIn(
    accountId,
    deviceId,
    [id],
    true,
    audience,
  );
  return message ?? null;
}

export function findMessages(
  accountId: string,
  deviceId: string,
  ids: string[],
): Promise<ChatMessage[]> {
  return findMessagesIn(accountId, deviceId, ids, true);
}

export function findMessagesForRelay(
  accountId: string,
  deviceId: string,
  ids: string[],
): Promise<ChatMessage[]> {
  return findMessagesIn(accountId, deviceId, ids, false);
}

async function findMessagesIn(
  accountId: string,
  deviceId: string,
  ids: string[],
  liveOnly: boolean,
  audience: MessageAudience = "external",
): Promise<ChatMessage[]> {
  if (ids.length === 0) return [];
  try {
    const rows = await prisma.message.findMany({
      omit: WITHOUT_RAW,
      include: WITH_JID,
      where: {
        account_id: accountId,
        device_id: deviceId,
        id: { in: ids },
        ...visibility(audience),
        ...(liveOnly ? { chat: { deleted_at: null } } : {}),
      },
    });
    return await toMessages(accountId, rows);
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function listMessages(
  accountId: string,
  deviceId: string,
  { chatId, before, after, limit, audience }: ListMessagesFilter,
): Promise<ChatMessage[]> {
  try {
    const rows = await prisma.message.findMany({
      omit: WITHOUT_RAW,
      include: WITH_JID,
      where: {
        account_id: accountId,
        device_id: deviceId,
        ...visibility(audience),
        ...(chatId === undefined ? {} : { chat_id: chatId }),
        ...(before
          ? {
              // The OR alone cannot use the index: each older page would
              // read again everything newer than it.
              occurred_at: { lte: before.sentAt },
              OR: [
                { occurred_at: { lt: before.sentAt } },
                { occurred_at: before.sentAt, id: { lt: before.id } },
              ],
            }
          : after
            ? {
                occurred_at: { gte: after.sentAt },
                OR: [
                  { occurred_at: { gt: after.sentAt } },
                  { occurred_at: after.sentAt, id: { gt: after.id } },
                ],
              }
            : {}),
      },
      // After a position, the oldest of the newer ones come first.
      orderBy: after
        ? [{ occurred_at: "asc" }, { id: "asc" }]
        : [{ occurred_at: "desc" }, { id: "desc" }],
      take: limit,
    });
    if (after) rows.reverse();
    return await toMessages(accountId, rows);
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function searchMessages(
  accountId: string,
  { deviceIds, chatId, query, before, limit }: SearchMessagesFilter,
): Promise<ChatMessage[]> {
  try {
    // The same expression as `message_search_idx`, so it is the one read.
    const found = await bounded(
      (tx) => tx.$queryRaw<{ id: string }[]>`
        SELECT m.id FROM message m
        WHERE m.account_id = ${accountId}
          AND to_tsvector('simple', message_search_text(m.content))
            @@ to_tsquery('simple', ${query})
          AND m.deleted_at IS NULL
          AND ${notACarrier("m")}
          -- Nor the messages of a deleted chat: it left the inbox.
          AND NOT EXISTS (
            SELECT 1 FROM chat c
            WHERE c.id = m.chat_id AND c.deleted_at IS NOT NULL)
          ${notOfNotifier("m")}
          ${deviceIds ? Prisma.sql`AND m.device_id = ANY(${deviceIds}::text[])` : Prisma.empty}
          ${chatId ? Prisma.sql`AND m.chat_id = ${chatId}` : Prisma.empty}
          ${
            before
              ? Prisma.sql`AND (m.occurred_at, m.id) < (${before.sentAt}, ${before.id})`
              : Prisma.empty
          }
        ORDER BY m.occurred_at DESC, m.id DESC
        LIMIT ${limit}`,
    );
    const ids = found.map(({ id }) => id);
    if (ids.length === 0) return [];
    const rows = await prisma.message.findMany({
      omit: WITHOUT_RAW,
      include: WITH_JID,
      where: { account_id: accountId, id: { in: ids }, ...NOT_A_CARRIER },
    });
    return await toMessages(accountId, inOrderOf(ids, rows));
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function readReceiptTargetInternal(
  chatId: string,
  readAt: Date,
  limit: number,
): Promise<(ReadReceiptTarget & { deviceType: DeviceType }) | null> {
  try {
    const chat = await prisma.chat.findUnique({
      where: { id: chatId },
      select: {
        account_id: true,
        jid: true,
        close_window_at: true,
        ...CHAT_PERSON,
      },
    });
    if (!chat) return null;
    const read = await prisma.message.findMany({
      where: {
        chat_id: chatId,
        device_id: chat.device_id,
        type: "INBOUND",
        // The rows of this mark only: one read by another path (a later
        // mark, a delete) owes no receipt from this job.
        read_at: readAt,
        wa_message_id: { not: null },
        deleted_at: null,
      },
      orderBy: [{ occurred_at: "desc" }, { id: "desc" }],
      take: limit,
      select: { wa_message_id: true, sender_jid: true },
    });
    if (read.length === 0) return null;
    return {
      accountId: chat.account_id,
      deviceId: chat.device_id,
      deviceType: chat.type,
      chatId,
      jid: chat.jid,
      igsid: personOf(chat).igsid,
      windowClosesAt: chat.close_window_at,
      messages: read.map((row) => ({
        waMessageId: row.wa_message_id!,
        senderJid: row.sender_jid,
      })),
    };
  } catch (error) {
    throw mapPrismaError(error);
  }
}
