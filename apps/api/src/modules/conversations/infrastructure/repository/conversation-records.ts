import {
  type ChatWindowSource,
  type UserAvatarRef,
  type DeviceType,
  type MessageDeletedScope,
  type MessageStatus,
  type StoredContent,
  type StoredMessageType,
} from "@kacto/shared-types";
import {
  CHAT_PERSON,
  personOf,
  type ChatPerson,
} from "@core/database/chat-person";
import { Prisma } from "@generated/prisma/client";
import type {
  chat_window_source,
  message as PrismaMessage,
} from "@generated/prisma/client";
import {
  Chat,
  type ChatAssignee,
} from "@modules/conversations/domain/entity/chat.entity";
import { type LastMessageProps } from "@modules/conversations/domain/entity/chat-preview.entity";
import { parseJson } from "@shared/util/parse-json";

/** A live chat and who has it, read under its lock. */
export interface LockedChat {
  id: string;
  device_id: string;
  type: DeviceType;
  is_group: boolean;
  contact_id: string | null;
  assignee_user_id: string | null;
  assignee_agent_id: string | null;
}

/** The original message, which only who received it reads, and what a send
 *  sends. They can be large. */
export const WITHOUT_RAW = { raw: true, outgoing: true } as const;

/** A chat and who it is with (`chat-person`): never its identity columns. */
export const CHAT = {
  id: true,
  jid: true,
  last_message_at: true,
  last_inbound_at: true,
  unread_count: true,
  close_window_at: true,
  window_opened_at: true,
  window_source: true,
  // Who answers it, by the chat's own keys: an agent that was deleted too.
  assignee_user: { select: { id: true, name: true, avatar_ref: true } },
  assignee_agent: { select: { id: true, key: true, name: true, color: true } },
  ...CHAT_PERSON,
} as const satisfies Prisma.chatSelect;

/** Only the list with previews reads these. */
export const PREVIEW = {
  ...CHAT,
  device: false,
  sector: { select: { id: true, name: true, emoji: true, color: true } },
  last_message: true,
  waiting_since: true,
  service_closed: true,
  has_post_messages: true,
} as const satisfies Prisma.chatSelect;

export const WITH_JID = {
  chat: { select: { jid: true } },
} as const;

type ChatRow = Prisma.chatGetPayload<{ select: typeof CHAT }>;

type PreviewRow = Prisma.chatGetPayload<{ select: typeof PREVIEW }>;

export type MessageRow = Omit<PrismaMessage, keyof typeof WITHOUT_RAW> & {
  chat: { jid: string | null };
};

/** `chat.last_message`, as the trigger `message_sync_chat` writes it. */
interface StoredLastMessage {
  id: string;
  type: "INBOUND" | "OUTBOUND";
  contentType: StoredMessageType;
  senderName: string | null;
  status: MessageStatus | null;
  content: string;
  occurredAt: string;
  errorCode: number | null;
  errorReason: string | null;
  /** Absent in a copy made before messages said for whom they were deleted. */
  deletedScope?: "EVERYONE" | "ME" | null;
}

const assigneeOf = ({
  assignee_user: user,
  assignee_agent: agent,
}: Pick<ChatRow, "assignee_user" | "assignee_agent">): ChatAssignee | null =>
  user
    ? {
        type: "user",
        id: user.id,
        name: user.name,
        // `user_avatar_ref_chk` keeps it in the list.
        avatarRef: user.avatar_ref as UserAvatarRef,
      }
    : agent
      ? { type: "agent", ...agent }
      : null;

export const deletedScopeOf = (
  scope: "EVERYONE" | "ME" | null | undefined,
): MessageDeletedScope | null =>
  scope === "EVERYONE" ? "everyone" : scope === "ME" ? "me" : null;

/** Each tab is a literal predicate, so the planner can use its partial index
 *  (`chat_unread_idx`, `chat_waiting_idx`, `chat_groups_idx`, each also
 *  without the deleted chats); a parameter would hide it. */
/** The chats of the notifier of Ações da IA are no conversation of the
 *  account: its device is found by no device read, so only the reads that
 *  span every device of the account need to leave them out. */
export const notOfNotifier = (chat: "chat" | "c" | "m"): Prisma.Sql =>
  Prisma.sql`AND NOT EXISTS (
    SELECT 1 FROM device nd
    WHERE nd.id = ${chat === "chat" ? Prisma.sql`chat` : chat === "c" ? Prisma.sql`c` : Prisma.sql`m`}.device_id AND nd.is_notifier)`;

const WINDOW_SOURCE = {
  STANDARD: "standard",
  AD: "ad",
} as const satisfies Record<chat_window_source, ChatWindowSource>;

export function toChat(row: ChatRow): Chat {
  return chatWithPerson(row, personOf(row));
}

export function chatWithPerson(
  row: Omit<ChatRow, "device">,
  person: ChatPerson,
): Chat {
  return new Chat({
    id: row.id,
    type: row.type,
    deviceId: row.device_id,
    jid: row.jid,
    contactId: person.contactId,
    phone: person.phone,
    name: person.name,
    username: person.username,
    lid: person.lid,
    bsuid: person.bsuid,
    igsid: person.igsid,
    isGroup: row.is_group,
    lastMessageAt: row.last_message_at,
    lastInboundAt: row.last_inbound_at,
    unreadCount: row.unread_count,
    windowClosesAt: row.close_window_at,
    windowOpenedAt: row.window_opened_at,
    windowSource: row.window_source && WINDOW_SOURCE[row.window_source],
    assignee: assigneeOf(row),
  });
}

export function toLastMessage(row: PreviewRow): LastMessageProps | null {
  const last = row.last_message as StoredLastMessage | null;
  return (
    last && {
      id: last.id,
      senderName: last.senderName,
      fromMe: last.type === "OUTBOUND",
      status: last.status,
      type: last.contentType,
      content: parseJson<StoredContent>(last.content),
      sentAt: new Date(last.occurredAt),
      errorReason: last.errorReason,
      deletedScope: deletedScopeOf(last.deletedScope),
    }
  );
}
