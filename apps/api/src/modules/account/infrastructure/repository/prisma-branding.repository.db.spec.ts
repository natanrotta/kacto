import { DEFAULT_BRANDING } from "@pingo/shared-types";
import { prisma } from "@core/database/prisma/prisma-client";
import { NotFoundError } from "@shared/error";
import { noTestDatabase } from "@test/database";
import { PrismaBrandingRepository } from "./prisma-branding.repository";

describe.skipIf(noTestDatabase)("PrismaBrandingRepository", () => {
  const brands = new PrismaBrandingRepository();

  it("isolates writes and resets, and refuses changes after soft deletion", async () => {
    const [a, b] = await prisma.$transaction([
      prisma.account.create({ data: { name: "A" } }),
      prisma.account.create({ data: { name: "B" } }),
    ]);
    const first = { ...DEFAULT_BRANDING, displayName: "Aurora" };
    const second = { ...DEFAULT_BRANDING, displayName: "Bosque" };
    try {
      await brands.save(a.id, first);
      expect(await brands.find(b.id)).toBeNull();
      await brands.save(b.id, second);
      expect(await brands.find(a.id)).toEqual(first);
      await brands.save(a.id, DEFAULT_BRANDING);
      expect(await brands.find(a.id)).toEqual(DEFAULT_BRANDING);
      expect(await brands.find(b.id)).toEqual(second);
      await prisma.account.update({
        where: { id: b.id },
        data: { deleted_at: new Date() },
      });
      expect(await brands.find(b.id)).toBeNull();
      await expect(brands.save(b.id, first)).rejects.toBeInstanceOf(
        NotFoundError,
      );
    } finally {
      await prisma.account.deleteMany({ where: { id: { in: [a.id, b.id] } } });
    }
  });
});
