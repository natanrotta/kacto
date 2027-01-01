import { randomUUID } from "node:crypto";
import { prisma } from "@core/database/prisma/prisma-client";
import { noTestDatabase } from "@test/database";
import { PrismaSiteLeadRepository } from "./prisma-site-lead.repository";

describe.skipIf(noTestDatabase)("site_lead", () => {
  const store = new PrismaSiteLeadRepository();
  const email = randomUUID() + "@example.org";
  afterEach(async () => {
    await prisma.site_lead.deleteMany({ where: { email } });
  });
  it("keeps a single original entry under concurrent retries", async () => {
    const lead = {
      name: "Ana Gomes",
      email,
      phone: "+5511988881234",
      source: "hero",
      utm: { medium: "social" },
    } as const;
    await Promise.all([store.addOnce(lead), store.addOnce(lead)]);
    await store.addOnce({
      ...lead,
      name: "Other",
      source: "cta",
      phone: "+5511988884321",
    });
    expect(await prisma.site_lead.findMany({ where: { email } })).toEqual([
      expect.objectContaining(lead),
    ]);
  });
  it("lists newest first, a page at a time, and searches name, e-mail and phone", async () => {
    const tag = randomUUID().slice(0, 8);
    const emails = [0, 1, 2].map((n) => tag + "-" + n + "@example.org");
    try {
      for (const [n, mail] of emails.entries())
        await prisma.site_lead.create({
          data: {
            name: "Lead " + tag + " " + n,
            email: mail,
            phone: "+551198888000" + n,
            source: "hero",
            created_at: new Date(Date.UTC(2031, 0, 1 + n)),
          },
        });
      const first = await store.list({ page: 1, limit: 2, search: tag });
      expect(first.meta).toEqual({
        page: 1,
        limit: 2,
        total: 3,
        totalPages: 2,
      });
      expect(first.data.map((lead) => lead.email)).toEqual([
        emails[2],
        emails[1],
      ]);
      expect(first.data[0]).toEqual({
        id: expect.any(String),
        name: "Lead " + tag + " 2",
        email: emails[2],
        phone: "+5511988880002",
        source: "hero",
        utm: null,
        createdAt: "2031-01-03T00:00:00.000Z",
      });
      const second = await store.list({ page: 2, limit: 2, search: tag });
      expect(second.data.map((lead) => lead.email)).toEqual([emails[0]]);
      expect(
        (
          await store.list({
            page: 1,
            limit: 20,
            search: emails[1]!.toUpperCase(),
          })
        ).data,
      ).toHaveLength(1);
      // `%` and `_` are searched as themselves.
      expect(
        (await store.list({ page: 1, limit: 20, search: tag + "%" })).meta
          .total,
      ).toBe(0);
    } finally {
      await prisma.site_lead.deleteMany({ where: { email: { in: emails } } });
    }
  });
});
