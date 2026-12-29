import { noTestDatabase, seedDevice } from "@test/database";
import { ConflictError, NotFoundError } from "@shared/error";
import { PrismaQuickTextsRepository } from "./prisma-quick-texts.repository";

describe.skipIf(noTestDatabase)("PrismaQuickTextsRepository", () => {
  it("folds accents, enforces uniqueness only in one account and scopes all writes", async () => {
    const one = await seedDevice();
    const two = await seedDevice();
    const repo = new PrismaQuickTextsRepository();
    const input = { title: "Saudação", shortcut: "olá", body: "Bom dia!" };
    try {
      const saved = await repo.save(one.accountId, input);
      await expect(
        repo.save(one.accountId, { ...input, shortcut: "OLA" }),
      ).rejects.toBeInstanceOf(ConflictError);
      await repo.save(two.accountId, input);
      await expect(
        repo.save(two.accountId, input, saved.id),
      ).rejects.toBeInstanceOf(NotFoundError);
      await expect(repo.remove(two.accountId, saved.id)).rejects.toBeInstanceOf(
        NotFoundError,
      );
      expect(await repo.list(one.accountId, "SAUDACAO", { take: 5 })).toEqual([
        saved,
      ]);
      await repo.save(
        one.accountId,
        { ...input, body: "Boa tarde!" },
        saved.id,
      );
      expect(await repo.list(one.accountId, "tarde", { take: 5 })).toHaveLength(
        1,
      );
      await repo.remove(one.accountId, saved.id);
      expect(await repo.list(one.accountId, "", { take: 5 })).toEqual([]);
    } finally {
      await one.remove();
      await two.remove();
    }
  });
});
