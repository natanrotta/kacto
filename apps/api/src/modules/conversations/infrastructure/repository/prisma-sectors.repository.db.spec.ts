import { projectHistory } from "../job/chat-history.job";
import { randomUUID } from "node:crypto";
import { prisma } from "@core/database/prisma/prisma-client";
import { addWhatsAppChat } from "@test/chats";
import { noTestDatabase, seedDevice } from "@test/database";
import { ConflictError, NotFoundError } from "@shared/error";
import { PrismaSectorsRepository } from "./prisma-sectors.repository";
import { listInbox } from "./inbox-queries";
describe.skipIf(noTestDatabase)("PrismaSectorsRepository", () => {
  it("isolates seats, supports multiple sectors per member, and filters a chat by its single current sector", async () => {
    const one = await seedDevice();
    const two = await seedDevice();
    try {
      const { accountId } = one;
      const repo = new PrismaSectorsRepository();
      const chat = await addWhatsAppChat(one, randomUUID() + "@lid");
      const user = await prisma.user.create({
        data: {
          account_id: accountId,
          name: "Ana",
          email: randomUUID() + "@example.com",
          memberships: { create: { account_id: accountId } },
        },
        include: { memberships: true },
      });
      const membershipIds = user.memberships.map((m) => m.id);
      const input = {
        name: "Pós-venda",
        emoji: "👩🏽‍💻",
        color: "blue",
        membershipIds,
      } as const;
      const id = await repo.save(accountId, input);
      const next = await repo.save(accountId, { ...input, name: "Suporte" });
      await expect(
        repo.save(accountId, { ...input, name: "POS-VENDA" }),
      ).rejects.toBeInstanceOf(ConflictError);
      await expect(repo.save(two.accountId, input)).rejects.toBeInstanceOf(
        NotFoundError,
      );
      const foreign = await repo.save(two.accountId, {
        ...input,
        membershipIds: [],
      });
      expect(await repo.list(accountId, "pos", { take: 3 }, false)).toEqual([
        expect.not.objectContaining({ members: expect.anything() }),
      ]);
      const sectors = await repo.list(accountId, "", { take: 3 }, true);
      expect(sectors.map((s) => s.memberCount)).toEqual([1, 1]);
      for (const sector of sectors)
        expect(sector).not.toHaveProperty("members");
      const detail = await repo.list(accountId, "", { take: 1 }, true, id);
      expect(detail[0]?.members).toEqual([
        {
          id: membershipIds[0],
          name: "Ana",
          email: user.email,
          avatarRef: user.avatar_ref,
        },
      ]);
      expect(await repo.list(two.accountId, "", { take: 1 }, true, id)).toEqual(
        [],
      );
      await expect(
        repo.assign(accountId, chat.id, foreign),
      ).rejects.toBeInstanceOf(NotFoundError);
      await expect(
        repo.assign(two.accountId, chat.id, foreign),
      ).rejects.toBeInstanceOf(NotFoundError);
      await expect(repo.remove(two.accountId, id)).rejects.toBeInstanceOf(
        NotFoundError,
      );
      const read = async (sectorId: string) =>
        (
          await listInbox(accountId, {
            tab: "all",
            limit: 2,
            sectorId,
            chatIds: [chat.id],
          })
        ).chats.map((c) => c.toJSON());
      expect(await read("none")).toHaveLength(1);
      await repo.assign(accountId, chat.id, id);
      expect(await read(id)).toMatchObject([
        { sector: { id, name: input.name } },
      ]);
      expect(await read("none")).toHaveLength(0);
      await repo.assign(accountId, chat.id, next);
      expect(await read(id)).toHaveLength(0);
      await repo.assign(accountId, chat.id, null);
      expect(await read("none")).toHaveLength(1);
      await repo.assign(accountId, chat.id, next);
      await repo.save(
        accountId,
        { ...input, name: "Atendimento", membershipIds: [] },
        next,
      );
      expect(await read(next)).toMatchObject([
        { sector: { name: "Atendimento" } },
      ]);
      expect(
        await repo.list(accountId, "atendimento", { take: 3 }, true),
      ).toMatchObject([{ id: next, memberCount: 0 }]);
      expect(
        await repo.list(
          accountId,
          "",
          { take: 3, membershipId: membershipIds[0]! },
          true,
        ),
      ).toMatchObject([{ id, memberCount: 1 }]);
      expect(
        await repo.list(
          accountId,
          "",
          { take: 3, membershipId: randomUUID() },
          true,
        ),
      ).toEqual([]);
      await repo.remove(accountId, next);
      await projectHistory();
      const events = await prisma.message.findMany({
        where: { chat_id: chat.id, content_type: "event" },
      });
      expect(events).toHaveLength(5);
      expect(events.map((row) => JSON.parse(row.content).event)).toContainEqual(
        { kind: "sector", from: "Atendimento", to: null },
      );
      expect(await read("none")).toHaveLength(1);
    } finally {
      await one.remove();
      await two.remove();
    }
  });
});
