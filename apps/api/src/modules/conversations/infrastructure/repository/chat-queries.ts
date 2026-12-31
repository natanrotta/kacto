import { userPhoneOf } from "@modules/messaging/domain/value-object/wa-jid";
import { phoneForms } from "@shared/util/phone-forms";
import { inOrderOf } from "@shared/util/in-order-of";
import { bounded } from "@core/database/bounded-read";
import { type DeviceType } from "@kacto/shared-types";
import { CHAT_CHANNEL } from "@modules/messaging/domain/value-object/chat-identity";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { Prisma } from "@generated/prisma/client";
import { Chat } from "@modules/conversations/domain/entity/chat.entity";
import type { ListChatsFilter } from "@modules/conversations/domain/repository/conversations-repository.interface";
import { CHAT, toChat } from "./conversation-records";
import { chatSearch } from "./inbox-queries";

export async function findChat(
  accountId: string,
  deviceId: string,
  key: string,
): Promise<Chat | null> {
  try {
    const chat = { account_id: accountId, device_id: deviceId };
    const row = await prisma.chat.findFirst({
      select: CHAT,
      where: {
        ...chat,
        ...(key.includes("@") ? { jid: key } : { id: key }),
        deleted_at: null,
      },
    });
    if (row) return toChat(row);
    const joined = await prisma.chat.findFirst({
      select: CHAT,
      where: {
        ...chat,
        aliases: { some: { device_id: deviceId, alias: key } },
        deleted_at: null,
      },
    });
    if (joined) return toChat(joined);
  } catch (error) {
    throw mapPrismaError(error);
  }
  // A chat known by its phone takes the person's LID once WhatsApp shows it.
  const phone = userPhoneOf(key);
  return phone ? findChatByPhone(accountId, deviceId, phone) : null;
}

export const findChatById = findChat;

export async function findChatsById(
  accountId: string,
  deviceId: string,
  ids: string[],
): Promise<Chat[]> {
  return findChats(accountId, deviceId, ids);
}

async function findChats(
  accountId: string,
  deviceId: string,
  ids: string[],
): Promise<Chat[]> {
  if (ids.length === 0) return [];
  try {
    const rows = await prisma.chat.findMany({
      select: CHAT,
      where: {
        account_id: accountId,
        device_id: deviceId,
        id: { in: ids },
      },
    });
    return rows.map((row) => toChat(row));
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function findChatByPhone(
  accountId: string,
  deviceId: string,
  phone: string,
): Promise<Chat | null> {
  try {
    // The person the chat's channel gave this phone for. One chat per
    // contact and device; the order only matters for a chat not linked yet.
    const row = await prisma.chat.findFirst({
      select: CHAT,
      where: {
        account_id: accountId,
        device_id: deviceId,
        is_group: false,
        deleted_at: null,
        OR: Object.entries(CHAT_CHANNEL).map(([type, channel]) => ({
          type: type as DeviceType,
          contact: {
            identities: {
              some: {
                channel,
                identifier_type: "PHONE",
                external_id: { in: phoneForms(phone) },
              },
            },
          },
        })),
      },
      orderBy: { last_inbound_at: { sort: "desc", nulls: "last" } },
    });
    return row ? toChat(row) : null;
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function listChatsByContact(
  accountId: string,
  contactId: string,
  limit: number,
  types?: readonly DeviceType[],
  before?: { at: Date | null; id: string },
): Promise<Chat[]> {
  try {
    const rows = await prisma.chat.findMany({
      select: CHAT,
      where: {
        account_id: accountId,
        contact_id: contactId,
        deleted_at: null,
        device: { is_notifier: false, deleted_at: null },
        ...(types && { type: { in: [...types] } }),
        ...(before &&
          (before.at === null
            ? { last_message_at: null, id: { lt: before.id } }
            : {
                OR: [
                  { last_message_at: { lt: before.at } },
                  { last_message_at: before.at, id: { lt: before.id } },
                  { last_message_at: null },
                ],
              })),
      },
      orderBy: [
        { last_message_at: { sort: "desc", nulls: "last" } },
        { id: "desc" },
      ],
      take: limit,
    });
    return rows.map((row) => toChat(row));
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function listChats(
  accountId: string,
  deviceId: string,
  filter: ListChatsFilter,
): Promise<Chat[]> {
  try {
    const search = filter.search?.trim();
    const query = (db: Prisma.TransactionClient) => db.$queryRaw<
      { id: string }[]
    >`
        SELECT c.id FROM chat c
        WHERE c.account_id = ${accountId} AND c.device_id = ${deviceId}
          AND c.deleted_at IS NULL
          ${search ? chatSearch(accountId, search) : Prisma.empty}
        ORDER BY c.last_message_at DESC NULLS LAST, c.id DESC
        LIMIT ${filter.limit}`;
    const ids = (await (search ? bounded(query) : query(prisma))).map(
      ({ id }) => id,
    );
    return inOrderOf(ids, await findChatsById(accountId, deviceId, ids));
  } catch (error) {
    throw mapPrismaError(error);
  }
}
