import { prisma } from "@core/database/prisma/prisma-client";
import { noTestDatabase, seedDevice } from "@test/database";
import { PrismaContactMergeRepository } from "./prisma-contact-merge.repository";
import { PrismaTrashRepository } from "@modules/account/infrastructure/repository/prisma-trash.repository";

it.skipIf(noTestDatabase)(
  "checks the preview again and never offers a second record or a repeated merge",
  async () => {
    const dev = await seedDevice();
    const { accountId } = dev;
    const repo = new PrismaContactMergeRepository();
    try {
      const user = await prisma.user.create({
        data: {
          account_id: accountId,
          name: "Admin",
          email: accountId + "@example.org",
          memberships: { create: { account_id: accountId, role: "ADMIN" } },
        },
      });
      const actor = { accountId, userId: user.id };
      const create = (name: string) =>
        prisma.contact.create({
          data: {
            account_id: accountId,
            name,
            source: "MANUAL",
            email: name + "@example.org",
          },
        });
      const a = await create("ana"),
        b = await create("bia");
      const tag = await prisma.tag.create({
        data: { account_id: accountId, label: "prospect", color: "blue" },
      });
      await prisma.contact_tag.create({
        data: { account_id: accountId, contact_id: b.id, tag_id: tag.id },
      });
      await prisma.tag.update({
        where: { id: tag.id },
        data: { deleted_at: new Date() },
      });
      const pair = { primary: a.id, secondary: b.id };
      const before = await repo.preview(actor, pair);
      await prisma.contact.update({
        where: { id: b.id },
        data: { name: "Bia Silva" },
      });
      await expect(
        repo.confirm(actor, {
          ...pair,
          revision: before.revision,
          useSecondary: [],
        }),
      ).rejects.toMatchObject({ statusCode: 409 });
      const { revision } = await repo.preview(actor, pair);
      const commit = () =>
        repo.confirm(actor, { ...pair, revision, useSecondary: [] });
      await commit();
      await expect(commit()).rejects.toMatchObject({ statusCode: 404 });
      expect(
        await prisma.contact.findUnique({ where: { id: b.id } }),
      ).toMatchObject({ merged_into_id: a.id });
      expect(
        await prisma.contact.findUnique({ where: { id: a.id } }),
      ).toMatchObject({ name: a.name, email: a.email });
      expect(
        await prisma.$queryRaw`SELECT value FROM contact_secondary_identity WHERE account_id=${accountId}`,
      ).toEqual([{ value: b.email }]);
      expect(
        await prisma.contact_tag.findFirst({
          where: { account_id: accountId, tag_id: tag.id },
        }),
      ).toMatchObject({ contact_id: a.id });
      expect(
        await prisma.contact_merge.findMany({
          where: { account_id: accountId },
        }),
      ).toMatchObject([{ actor_user_id: user.id, revision }]);
      expect(
        (await new PrismaTrashRepository().list(actor, { entity: "contact" }))
          .items,
      ).toEqual([]);
      expect(
        await prisma.account_event.count({
          where: { account_id: accountId, type: "contact.merged" },
        }),
      ).toBe(1);
      const third = await create("clara");
      await prisma.$executeRaw`SELECT merge_contacts(${a.id},${third.id},NULL)`;
      expect(
        await prisma.$queryRaw`SELECT contact_id FROM contact_secondary_identity WHERE account_id=${accountId} AND value=${b.email}`,
      ).toEqual([{ contact_id: third.id }]);
      await expect(create("bia")).rejects.toThrow();
    } finally {
      await dev.remove();
    }
  },
);
