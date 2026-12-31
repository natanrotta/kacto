import type { DeviceType } from "@kacto/shared-types";
import type { ChannelRegistry } from "@modules/conversations/application/service/channel-registry.service";
import type { IConversationsRepository } from "@modules/conversations/domain/repository/conversations-repository.interface";
import { isConversationJid } from "@modules/messaging/domain/value-object/wa-jid";
import { BadRequestError, NotFoundError } from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";

/** Who a call is about, as the caller names it. `key` is how a tool names a
 *  chat of the device (its `chatKey`), or a phone, digits only. */
export type ChatTarget =
  | { chatId: string }
  | { chatJid: string }
  | { phone: string }
  | { key: string };

/**
 * The chat as its channel names it (WhatsApp's `jid`, or Kacto CRM's `id`), or a
 * phone, digits only. A chat's id is looked up, in the device, when the
 * channel names chats by jid.
 */
export async function chatKeyOf(
  channels: ChannelRegistry,
  conversations: IConversationsRepository,
  device: { accountId: string; id: string; type: DeviceType },
  to: ChatTarget,
): Promise<string> {
  if ("phone" in to) return to.phone.replace(/\D/g, "");
  const byJid = channels.capabilities(device.type).chatKey === "jid";
  if ("key" in to) {
    // A tool may name any chat by its id.
    if (!byJid || /^\d+$/.test(to.key) || isConversationJid(to.key)) {
      return to.key;
    }
    to = { chatId: to.key };
  }
  if ("chatJid" in to) {
    if (byJid) return to.chatJid;
    throw new BadRequestError(
      `A ${device.type} device names its chats by chatId`,
      undefined,
      ErrorCodes.CHANNEL_NOT_SUPPORTED,
    );
  }
  if (!byJid) return to.chatId;
  const chat = await conversations.findChatById(
    device.accountId,
    device.id,
    to.chatId,
  );
  if (!chat?.jid) {
    throw new NotFoundError(
      "Chat not found",
      undefined,
      ErrorCodes.CHAT_NOT_FOUND,
    );
  }
  return chat.jid;
}
