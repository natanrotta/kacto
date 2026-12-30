import { noTestDatabase, seedDevice } from "@test/database";
import { prisma } from "@core/database/prisma/prisma-client";
import { PrismaConversationsRepository } from "../repository/prisma-conversations.repository";
import { projectHistory } from "./chat-history.job";

it.skipIf(noTestDatabase)(
  "filters the service flag independently of unread, response and channel state",
  async () => {
    const dev = await seedDevice();
    const { accountId, deviceId } = dev;
    const repo = new PrismaConversationsRepository();
    try {
      const chat = await prisma.chat.create({
        data: {
          account_id: accountId,
          device_id: deviceId,
          jid: "1@g.us",
          is_group: true,
          unread_count: 4,
          last_message_at: new Date(),
          waiting_since: new Date(),
        },
      });
      const list = async (service?: "open" | "closed") =>
        (
          await repo.listInbox(accountId, {
            tab: "unread",
            limit: 10,
            reply: "waiting",
            service,
          })
        ).chats.map((c) => c.toJSON().id);
      expect(await list("open")).toEqual([chat.id]);
      expect(await repo.setService("other", chat.id, "user", true)).toBe(false);
      await Promise.all([
        repo.setService(accountId, chat.id, "user", true),
        repo.setService(accountId, chat.id, "user", true),
      ]);
      expect(await list("open")).toEqual([]);
      expect(await list("closed")).toEqual([chat.id]);
      expect(await list()).toEqual([chat.id]);
      const messages = () =>
        prisma.message.findMany({
          where: { account_id: accountId, chat_id: chat.id },
        });
      expect(await messages()).toEqual([]);
      await projectHistory();
      await projectHistory();
      expect(await messages()).toMatchObject([
        { type: "INTERNAL", content_type: "event" },
      ]);
      const state = await prisma.chat.findUniqueOrThrow({
        where: { id: chat.id },
      });
      expect(state).toMatchObject({
        service_closed: true,
        unread_count: 4,
        last_message_at: chat.last_message_at,
        waiting_since: chat.waiting_since,
        close_window_at: chat.close_window_at,
        routing_version: chat.routing_version,
      });
      await repo.setService(accountId, chat.id, "user", false);
      expect(await list("open")).toEqual([chat.id]);
    } finally {
      await dev.remove();
    }
  },
);
