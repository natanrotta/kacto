import { randomUUID } from "node:crypto";
import { prisma } from "@core/database/prisma/prisma-client";
import { addWhatsAppChat } from "@test/chats";
import { noTestDatabase, seedDevice } from "@test/database";
import { NotFoundError } from "@shared/error";
import { PrismaChatNotesRepository } from "./prisma-chat-notes.repository";

describe.skipIf(noTestDatabase)("PrismaChatNotesRepository", () => {
  it("keeps notes out of messages and across chat and tenant boundaries", async () => {
    const device = await seedDevice();
    try {
      const { accountId } = device;
      const chat = await addWhatsAppChat(device, randomUUID() + "@lid");
      const other = await addWhatsAppChat(device, randomUUID() + "@lid");
      const user = await prisma.user.create({
        data: {
          account_id: accountId,
          name: "Anna",
          email: randomUUID() + "@example.com",
        },
      });
      const repo = new PrismaChatNotesRepository();
      const scope = { accountId, chatId: chat.id };
      const saved = await repo.save(scope, user.id, "private");
      expect(saved.authorName).toBe("Anna");
      expect(await prisma.message.count({ where: { chat_id: chat.id } })).toBe(
        0,
      );
      for (const wrong of [
        { accountId, chatId: other.id },
        { ...scope, accountId: randomUUID() },
      ]) {
        expect(await repo.list(wrong, { take: 10 })).toEqual([]);
        await expect(
          repo.save(wrong, user.id, "no", saved.id),
        ).rejects.toBeInstanceOf(NotFoundError);
        await expect(repo.remove(wrong, saved.id)).rejects.toBeInstanceOf(
          NotFoundError,
        );
      }
      const edited = await repo.save(scope, user.id, "edited", saved.id);
      expect(edited).toEqual({ ...saved, body: "edited" });
      expect(await repo.list(scope, { take: 10 })).toEqual([edited]);
      await repo.remove(scope, saved.id);
      expect(await repo.list(scope, { take: 10 })).toEqual([]);
    } finally {
      await device.remove();
    }
  });
});
