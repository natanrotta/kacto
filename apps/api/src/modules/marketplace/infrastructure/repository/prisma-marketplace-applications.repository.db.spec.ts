import { randomUUID } from "node:crypto";
import { prisma } from "@core/database/prisma/prisma-client";
import { PrismaTagsRepository } from "@modules/contacts/infrastructure/repository/prisma-tags.repository";
import { TagPackService } from "@modules/marketplace/application/service/tag-pack.service";
import { noTestDatabase } from "@test/database";
import { PrismaMarketplaceApplicationsRepository } from "./prisma-marketplace-applications.repository";

describe.skipIf(noTestDatabase)(
  "PrismaMarketplaceApplicationsRepository",
  () => {
    const applications = new PrismaMarketplaceApplicationsRepository();
    const packs = new TagPackService(new PrismaTagsRepository());
    const wanted = [
      { label: "Quente", color: "red" as const },
      { label: "Frio", color: "blue" as const },
    ];
    let accountId: string;
    let otherId: string;
    let userId: string;

    const request = (overrides = {}) => ({
      accountId,
      userId,
      modelKey: "tags-temperatura",
      requestId: randomUUID(),
      ...overrides,
    });
    const labels = async (id = accountId) =>
      (await prisma.tag.findMany({ where: { account_id: id } }))
        .map(({ label }) => label)
        .sort();

    beforeEach(async () => {
      const [mine, other] = await prisma.$transaction([
        prisma.account.create({ data: { name: "mine" } }),
        prisma.account.create({ data: { name: "other" } }),
      ]);
      accountId = mine.id;
      otherId = other.id;
      const user = await prisma.user.create({
        data: {
          account_id: accountId,
          name: "Ana",
          email: `${randomUUID()}@example.com`,
        },
      });
      userId = user.id;
    });

    afterEach(async () => {
      await prisma.user.deleteMany({ where: { id: userId } });
      await prisma.account.deleteMany({
        where: { id: { in: [accountId, otherId] } },
      });
    });

    it("records what it wrote, for the account that asked", async () => {
      const done = await applications.applyOnce(request(), () =>
        packs.apply(accountId, wanted),
      );
      expect(done.toJSON().parts.map(({ isNew }) => isNew)).toEqual([
        true,
        true,
      ]);
      expect(await labels()).toEqual(["Frio", "Quente"]);
      expect(await applications.lastByModel(accountId)).toEqual([
        { modelKey: "tags-temperatura", at: expect.any(Date), by: "Ana" },
      ]);
      expect(await applications.lastByModel(otherId)).toEqual([]);
      expect(await applications.latest(otherId, "tags-temperatura")).toBeNull();
      expect(await applications.latest(accountId, "tags-origem")).toBeNull();
      expect(
        (await applications.latest(accountId, "tags-temperatura"))?.toJSON(),
      ).toEqual(done.toJSON());
    });

    it("keeps the last application of each model, and outlives its user", async () => {
      const first = await applications.applyOnce(request(), async () => []);
      await applications.uninstall(accountId, "tags-temperatura");
      const second = await applications.applyOnce(request(), async () => []);
      await prisma.marketplace_application.update({
        where: { id: first.toJSON().id },
        data: { created_at: new Date("2026-01-01") },
      });
      await prisma.user.update({
        where: { id: userId },
        data: { deleted_at: new Date() },
      });
      expect((await applications.lastByModel(accountId))[0]?.by).toBeNull();
      expect(
        (await applications.latest(accountId, "tags-temperatura"))?.toJSON(),
      ).toEqual(second.toJSON());
      await prisma.user.delete({ where: { id: userId } });
      expect(await applications.lastByModel(accountId)).toEqual([
        {
          modelKey: "tags-temperatura",
          at: new Date(second.toJSON().appliedAt),
          by: null,
        },
      ]);
    });

    it("removes the account installation only and ignores a delayed retry", async () => {
      const first = request();
      const write = () => packs.apply(accountId, wanted);
      const original = await applications.applyOnce(first, write);
      await applications.applyOnce({ ...first, accountId: otherId }, () =>
        packs.apply(otherId, wanted),
      );
      await applications.uninstall(accountId, first.modelKey);
      expect((await applications.applyOnce(first, write)).toJSON()).toEqual(
        original.toJSON(),
      );
      expect(await applications.lastByModel(accountId)).toEqual([]);
      expect(await applications.latest(accountId, first.modelKey)).toBeNull();
      expect(await applications.lastByModel(otherId)).toHaveLength(1);
      expect(await labels()).toEqual(["Frio", "Quente"]);
    });

    it("applies once when the same request comes twice at the same time", async () => {
      const same = request();
      const write = vi.fn(() => packs.apply(accountId, wanted));
      const [a, b] = await Promise.all([
        applications.applyOnce(same, write),
        applications.applyOnce(same, write),
      ]);
      expect(b.toJSON()).toEqual(a.toJSON());
      expect(write).toHaveBeenCalledTimes(1);
      const again = await applications.applyOnce(same, write);
      expect(again.toJSON()).toEqual(a.toJSON());
      expect(
        await prisma.marketplace_application.count({
          where: { account_id: accountId },
        }),
      ).toBe(1);
    });

    it("takes the same request of another model for a new one", async () => {
      const mine = request();
      await applications.applyOnce(mine, async () => []);
      const other = await applications.applyOnce(
        { ...mine, modelKey: "tags-origem" },
        async () => [],
      );
      expect(other.modelKey).toBe("tags-origem");
    });

    it("does not take the request of another account for its own", async () => {
      const mine = request();
      await applications.applyOnce(mine, () => packs.apply(accountId, wanted));
      await applications.applyOnce({ ...mine, accountId: otherId }, () =>
        packs.apply(otherId, wanted),
      );
      expect(await labels(otherId)).toEqual(["Frio", "Quente"]);
    });

    it("leaves nothing behind when it fails half way, and can be tried again", async () => {
      const same = request();
      const failure = new Error("half way");
      await expect(
        applications.applyOnce(same, async () => {
          await packs.apply(accountId, wanted);
          throw failure;
        }),
      ).rejects.toMatchObject({ statusCode: 500 });
      expect(await labels()).toEqual([]);
      expect(await applications.lastByModel(accountId)).toEqual([]);
      await applications.applyOnce(same, () => packs.apply(accountId, wanted));
      expect(await labels()).toEqual(["Frio", "Quente"]);
    });
  },
);
