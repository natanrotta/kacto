import { PrismaTrashRepository } from "@modules/account/infrastructure/repository/prisma-trash.repository";
import {
  findMessage,
  findMessagesForRelay,
  listMessages,
  searchMessages,
} from "./message-queries";
import { randomUUID } from "node:crypto";
import { prisma } from "@core/database/prisma/prisma-client";
import { addWhatsAppChat } from "@test/chats";
import { noTestDatabase, seedDevice } from "@test/database";
import { NotFoundError } from "@shared/error";
import { PrismaChatNotesRepository } from "./prisma-chat-notes.repository";

describe.skipIf(noTestDatabase)("PrismaChatNotesRepository", () => {
  it("paginates private notes only in the dashboard and protects external messages", async () => {
    const device = await seedDevice();
    try {
      const { accountId } = device;
      const chat = await addWhatsAppChat(device, randomUUID() + "@lid");
      const other = await addWhatsAppChat(device, randomUUID() + "@lid");
      const user = await prisma.user.create({
        data: {
          account_id: accountId,
          name: "Anna",
          memberships: { create: { account_id: accountId, role: "ADMIN" } },
          email: randomUUID() + "@example.com",
        },
      });
      const repo = new PrismaChatNotesRepository();
      const scope = { accountId, chatId: chat.id };
      await expect(
        repo.save({ ...scope, chatId: randomUUID() }, user.id, "no chat"),
      ).rejects.toBeInstanceOf(NotFoundError);
      await expect(
        repo.save(scope, randomUUID(), "no author"),
      ).rejects.toBeInstanceOf(NotFoundError);
      const saved = await repo.save(scope, user.id, "private");
      const { deviceId } = device;
      const list = (includeNotes = false) =>
        listMessages(accountId, deviceId, {
          chatId: chat.id,
          limit: 10,
          audience: includeNotes ? "dashboard" : "external",
        });
      expect(saved.toJSON()).toMatchObject({
        type: "note",
        senderName: "Anna",
        content: { text: "private" },
        status: null,
        waMessageId: null,
      });
      expect((await list(true)).map((m) => m.id)).toEqual([saved.id]);
      expect(await list()).toEqual([]);
      expect(await findMessage(accountId, deviceId, saved.id)).toBeNull();
      expect(
        await findMessagesForRelay(accountId, deviceId, [saved.id]),
      ).toEqual([]);
      expect(
        await searchMessages(accountId, {
          chatId: chat.id,
          query: "private",
          limit: 10,
        }),
      ).toEqual([]);
      expect(
        await prisma.chat.findUniqueOrThrow({ where: { id: chat.id } }),
      ).toMatchObject({
        last_message: null,
        unread_count: 0,
        waiting_since: null,
      });
      expect(
        await prisma.account_event.count({
          where: { chat_id: chat.id, type: { startsWith: "chat.message" } },
        }),
      ).toBe(0);
      const incoming = await prisma.message.create({
        data: {
          chat_id: chat.id,
          device_id: deviceId,
          account_id: accountId,
          type: "INBOUND",
          content_type: "text",
          content: '{"text":"Hello"}',
          wa_message_id: randomUUID(),
          occurred_at: new Date(),
        },
      });
      await expect(repo.remove(scope, incoming.id)).rejects.toBeInstanceOf(
        NotFoundError,
      );
      await expect(
        repo.save(scope, user.id, "no", incoming.id),
      ).rejects.toBeInstanceOf(NotFoundError);
      await prisma.message.delete({ where: { id: incoming.id } });
      expect(
        (await prisma.chat.findUniqueOrThrow({ where: { id: chat.id } }))
          .last_message,
      ).toBeNull();
      for (const wrong of [
        { accountId, chatId: other.id },
        { ...scope, accountId: randomUUID() },
      ]) {
        await expect(
          repo.save(wrong, user.id, "no", saved.id),
        ).rejects.toBeInstanceOf(NotFoundError);
        await expect(repo.remove(wrong, saved.id)).rejects.toBeInstanceOf(
          NotFoundError,
        );
      }
      const edited = await repo.save(scope, user.id, "edited", saved.id);
      expect(edited.toJSON()).toMatchObject({
        id: saved.id,
        content: { text: "edited" },
        editedAt: expect.any(String),
      });
      expect(
        (
          await findMessage(accountId, deviceId, saved.id, "dashboard")
        )?.toJSON(),
      ).toEqual(edited.toJSON());
      await repo.remove(scope, saved.id);
      expect(await list(true)).toEqual([]);
      const trash = new PrismaTrashRepository(),
        actor = { accountId, userId: user.id };
      const [target] = (await trash.list(actor, { entity: "chat_note" })).items;
      expect(target).toMatchObject({ id: saved.id, label: "edited" });
      await trash.restore(actor, { target: target!, dependents: [] });
      expect(await list()).toEqual([]);
      expect(await findMessage(accountId, deviceId, saved.id)).toBeNull();
      expect((await list(true)).map((note) => note.toJSON())).toEqual([
        edited.toJSON(),
      ]);
      await repo.remove(scope, saved.id);
      await expect(
        trash.restore(actor, { target: target!, dependents: [] }),
      ).rejects.toThrow();
      await prisma.$executeRaw`UPDATE archived_chat_note SET deleted_at=now()-interval '720 hours' WHERE id=${saved.id}`;
      expect((await trash.list(actor, { entity: "chat_note" })).items).toEqual(
        [],
      );
    } finally {
      await device.remove();
    }
  });
});
