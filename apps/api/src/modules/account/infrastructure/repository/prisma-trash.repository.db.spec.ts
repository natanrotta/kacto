import { purgeTurn } from "./trash-purge";
import { randomUUID } from "node:crypto";
import { seedDevice, noTestDatabase } from "@test/database";
import { prisma } from "@core/database/prisma/prisma-client";
import { PrismaTrashRepository } from "./prisma-trash.repository";
import { PrismaPipelinesRepository } from "@modules/pipeline/infrastructure/repository/prisma-pipelines.repository";
import { PrismaPipelineGroupsRepository } from "@modules/pipeline/infrastructure/repository/prisma-pipeline-groups.repository";
import { PrismaContactsRepository } from "@modules/contacts/infrastructure/repository/prisma-contacts.repository";
import { userOrigin } from "@modules/activity/domain/value-object/actor";

describe.skipIf(noTestDatabase)("trash access and generations", () => {
  const repo = new PrismaTrashRepository();
  let dev: Awaited<ReturnType<typeof seedDevice>>;
  let actor: { accountId: string; userId: string };
  let contactId: string;
  beforeEach(async () => {
    dev = await seedDevice();
    const account_id = dev.accountId;
    const user = await prisma.user.create({
      data: {
        account_id,
        name: "Admin",
        email: randomUUID() + "@example.org",
        memberships: { create: { account_id, role: "ADMIN" } },
      },
    });
    actor = { accountId: account_id, userId: user.id };
    contactId = (
      await prisma.contact.create({
        data: { account_id, name: "Ana", source: "MANUAL" },
      })
    ).id;
  });
  afterEach(async () => {
    await dev.remove();
  });
  const contacts = async () =>
    (await repo.list(actor, { entity: "contact" })).items;
  const retire = () =>
    new PrismaContactsRepository().softDelete(
      actor.accountId,
      contactId,
      userOrigin(actor.userId),
    );
  it("excludes earlier deletions, keeps optional dependents and rejects a stale generation", async () => {
    const { accountId } = actor;
    const group = await new PrismaPipelineGroupsRepository().create(accountId, {
      name: "Sales",
      color: "gray",
      emoji: "🚀",
    });
    const { pipeline, stages } = await new PrismaPipelinesRepository().create(
      accountId,
      { groupId: group.id, name: "Sales" },
    );
    const deal = (position: string) =>
      prisma.deal.create({
        data: {
          account_id: accountId,
          contact_id: contactId,
          pipeline_id: pipeline.id,
          stage_id: stages[0]!.id,
          position,
        },
      });
    const old = await deal("a0");
    await prisma.deal.update({
      where: { id: old.id },
      data: { deleted_at: new Date() },
    });
    const keep = await deal("a1"),
      restore = await deal("a2");
    await retire();
    const target = (await contacts())[0]!;
    const options = await repo.preview(actor, target);
    expect(options.map((r) => r.id).sort()).toEqual(
      [keep.id, restore.id].sort(),
    );
    const selected = options.filter((r) => r.id === restore.id);
    await repo.restore(actor, { target, dependents: selected });
    expect(await contacts()).toHaveLength(0);
    expect(
      (
        await prisma.deal.findMany({
          where: { account_id: accountId, deleted_at: null },
        })
      ).map((d) => d.id),
    ).toEqual([restore.id]);
    await retire();
    await expect(
      repo.restore(actor, { target, dependents: selected }),
    ).rejects.toMatchObject({ statusCode: 404 });
    expect((await contacts())[0]?.generation).not.toBe(target.generation);
  });
  it("denies a member, including a demoted administrator and a different account", async () => {
    await retire();
    const target = (await contacts())[0]!;
    await expect(
      repo.preview({ ...actor, accountId: randomUUID() }, target),
    ).rejects.toMatchObject({ statusCode: 403 });
    await prisma.account_membership.updateMany({
      where: { user_id: actor.userId },
      data: { role: "USER" },
    });
    await expect(contacts()).rejects.toMatchObject({ statusCode: 403 });
    await expect(
      repo.restore(actor, { target, dependents: [] }),
    ).rejects.toMatchObject({ statusCode: 403 });
  });
  it("keeps a restored chat closed, expires at the exact 720-hour deadline", async () => {
    const group = await prisma.chat.create({
      data: {
        account_id: actor.accountId,
        device_id: dev.deviceId,
        is_group: true,
        jid: "35@g.us",
        service_closed: true,
      },
    });
    await prisma.chat.update({
      where: { id: group.id },
      data: { deleted_at: new Date() },
    });
    const target = (await repo.list(actor, { entity: "chat" })).items[0]!;
    await repo.restore(actor, { target, dependents: [] });
    expect(
      await prisma.chat.findUnique({ where: { id: group.id } }),
    ).toMatchObject({ deleted_at: null, service_closed: true });
    await prisma.$executeRaw`UPDATE contact SET deleted_at=now()-interval '720 hours' WHERE id=${contactId}`;
    expect(await contacts()).toEqual([]);
    expect(await purgeTurn("contact", actor.accountId)).toBe(false);
    await prisma.$executeRaw`INSERT INTO crm_purge_pilot(account_id) VALUES (${actor.accountId})`;
    expect(await purgeTurn("contact", actor.accountId)).toBe(true);
    expect(await purgeTurn("contact", actor.accountId)).toBe(false);
    expect(
      await prisma.contact.findUnique({ where: { id: contactId } }),
    ).toBeNull();
    expect(
      await prisma.chat.findUnique({ where: { id: group.id } }),
    ).toMatchObject({ service_closed: true });
  });
  it("keeps a separately deleted child and hands off shared attachments only at expiry", async () => {
    const { accountId } = actor;
    const group = await prisma.chat.create({
      data: {
        account_id: accountId,
        device_id: dev.deviceId,
        is_group: true,
        jid: "42@g.us",
      },
    });
    await prisma.$executeRaw`INSERT INTO crm_purge_pilot(account_id) VALUES (${accountId})`;
    const key = randomUUID();
    await prisma.$executeRaw`INSERT INTO message(account_id,device_id,chat_id,type,content_type,content,wa_message_id,occurred_at,media_key)
    SELECT ${accountId},${dev.deviceId},${group.id},'INBOUND','text','{}',gen_random_uuid()::text,now(),${key} FROM generate_series(1,201)`;
    await prisma.$executeRaw`UPDATE chat SET deleted_at=now()-interval '721 hours' WHERE id=${group.id}`;
    try {
      expect(await purgeTurn("chat", accountId)).toBe(true);
      expect(await prisma.message.count({ where: { chat_id: group.id } })).toBe(
        1,
      );
      expect(
        await prisma.media_deletion.findUnique({ where: { key } }),
      ).toBeTruthy();
      expect(await purgeTurn("chat", accountId)).toBe(true);
      expect(
        await prisma.chat.findUnique({ where: { id: group.id } }),
      ).toBeNull();
    } finally {
      await prisma.media_deletion.deleteMany({ where: { key } });
    }
  });
});
