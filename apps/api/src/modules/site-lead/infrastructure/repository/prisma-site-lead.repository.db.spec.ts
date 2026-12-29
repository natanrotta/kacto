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
});
