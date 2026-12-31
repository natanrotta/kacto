import { PrismaTagsRepository } from "@modules/contacts/infrastructure/repository/prisma-tags.repository";
import { addWhatsAppChat } from "@test/chats";
import { PrismaScheduledMessagesRepository } from "@modules/conversations/infrastructure/repository/prisma-scheduled-messages.repository";
import { purgeTurn } from "./trash-purge";
import { randomUUID } from "node:crypto";
import { seedDevice, noTestDatabase } from "@test/database";
import { prisma } from "@core/database/prisma/prisma-client";
import { PrismaTrashRepository } from "./prisma-trash.repository";
import { PrismaPipelinesRepository } from "@modules/pipeline/infrastructure/repository/prisma-pipelines.repository";
import { PrismaPipelineGroupsRepository } from "@modules/pipeline/infrastructure/repository/prisma-pipeline-groups.repository";
import { PrismaContactsRepository } from "@modules/contacts/infrastructure/repository/prisma-contacts.repository";
import { userOrigin } from "@modules/activity/domain/value-object/actor";

import { deleteForMe } from "@modules/conversations/infrastructure/repository/conversation-writes";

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
  it("filters labels and inclusive deletion times before pagination within the account", async () => {
    const other = await seedDevice();
    try {
      const end = Date.now() - 10000;
      const start = end - 86400000;
      const row = (name: string, at: number, account_id = actor.accountId) => ({
        name,
        account_id,
        source: "MANUAL" as const,
        deleted_at: new Date(at),
        deletion_id: randomUUID(),
      });
      await prisma.contact.createMany({
        data: [
          ...Array.from({ length: 21 }, (_, i) =>
            row("João 50%_ " + i, i === 0 ? start : end),
          ),
          row("João 50%_ antes", start - 1),
          row("João 50%_ depois", end + 1),
          row("João 50%_ outra", end, other.accountId),
          row("João 50xy", end),
        ],
      });
      const filters = {
        entity: "contact" as const,
        search: "JOAO 50%_",
        from: new Date(start).toISOString(),
        to: new Date(end).toISOString(),
      };
      const page = await repo.list(actor, filters);
      expect(page.items).toHaveLength(20);
      expect(
        page.items.every(
          (item) =>
            /^João 50%_ [0-9]+$/.test(item.label) &&
            item.deletedAt === filters.to,
        ),
      ).toBe(true);
      const cursor = page.next!;
      const tail = await repo.list(actor, { ...filters, cursor });
      expect(tail.items.map((item) => item.label)).toEqual(["João 50%_ 0"]);
      expect(tail.next).toBeNull();
      await expect(
        repo.list(actor, { ...filters, cursor, search: "other" }),
      ).rejects.toMatchObject({ statusCode: 400 });
      await expect(
        repo.list(actor, { ...filters, cursor, from: filters.to }),
      ).rejects.toMatchObject({ statusCode: 400 });
    } finally {
      await other.remove();
    }
  });

  it("shows a removal snapshot, requires a new invitation and expires only the selected tenant and family", async () => {
    const { accountId } = actor;
    const other = await seedDevice();
    try {
      const member = await prisma.user.create({
        data: {
          name: "Bea",
          email: randomUUID() + "@example.org",
          account_id: accountId,
          memberships: {
            create: [
              { account_id: accountId },
              { account_id: other.accountId },
            ],
          },
        },
      });
      const where = { account_id: accountId, user_id: member.id };
      await prisma.account_membership.updateMany({
        where,
        data: { deleted_at: new Date() },
      });
      await prisma.user.update({
        where: { id: member.id },
        data: { name: "Private" },
      });
      const target = (await repo.list(actor, { entity: "member" })).items[0]!;
      expect(target.label).toBe("Bea");
      await expect(
        repo.restore(actor, { target, dependents: [] }),
      ).rejects.toMatchObject({ statusCode: 409 });
      await prisma.$executeRaw`UPDATE account_membership SET deleted_at=now()-interval '720 hours' WHERE id=${target.id}`;
      await prisma.$executeRaw`INSERT INTO crm_purge_family(account_id,entity) VALUES (${accountId},'local_message')`;
      expect(await purgeTurn("member", accountId)).toBe(false);
      await prisma.$executeRaw`INSERT INTO crm_purge_family(account_id,entity) VALUES (${accountId},'member')`;
      expect(await purgeTurn("member", accountId)).toBe(true);
      expect(await purgeTurn("member", accountId)).toBe(false);
      expect(
        await prisma.account_membership.findMany({
          where: { user_id: member.id },
          select: { account_id: true, deleted_at: true },
        }),
      ).toEqual([{ account_id: other.accountId, deleted_at: null }]);
    } finally {
      await other.remove();
    }
  });
  it("paginates the same deletion instant and restores only local text, never a provider send", async () => {
    const { accountId, userId } = actor;
    const chat = await addWhatsAppChat(dev, randomUUID() + "@lid", {
      name: "Ana",
    });
    const now = new Date();
    const erase = (id: string) => deleteForMe(accountId, dev.deviceId, id, now);
    const draft = async (providerId: string | null) => {
      const { id } = await prisma.message.create({
        data: {
          account_id: accountId,
          device_id: dev.deviceId,
          chat_id: chat.id,
          type: "OUTBOUND",
          source: "dashboard",
          sent_by_user_id: userId,
          content_type: "text",
          content: '{"text":"Private"}',
          status: "FAILED",
          outgoing: '{"type":"text"}',
          occurred_at: now,
          wa_message_id: providerId,
        },
      });
      expect(await erase(id)).toBe("deleted");
      return id;
    };
    await draft(randomUUID());
    const ids = [];
    for (let i = 0; i < 21; i++) ids.push(await draft(null));
    const page = await repo.list(actor, { entity: "local_message" });
    expect(page.items).toHaveLength(20);
    const tail = await repo.list(actor, {
      entity: "local_message",
      cursor: page.next!,
    });
    expect(tail.next).toBeNull();
    expect([...page.items, ...tail.items].map((item) => item.id)).toEqual(
      ids.sort().reverse(),
    );
    const target = page.items[0]!;
    expect(target.label).toBe("Private");
    await repo.restore(actor, { target, dependents: [] });
    await expect(
      repo.restore(actor, { target, dependents: [] }),
    ).rejects.toMatchObject({ statusCode: 404 });
    expect(
      await prisma.message.findUnique({ where: { id: target.id } }),
    ).toMatchObject({
      content: '{"text":"Private"}',
      status: "FAILED",
      deleted_at: null,
      outgoing: null,
      wa_message_id: null,
    });
    await prisma.$executeRaw`INSERT INTO crm_purge_pilot(account_id) VALUES (${accountId})`;
    await prisma.$executeRaw`UPDATE archived_local_message SET deleted_at=now()-interval '720 hours' WHERE account_id=${accountId}`;
    for (let index = 0; index < 20; index++)
      expect(await purgeTurn("local_message", accountId)).toBe(true);
    expect(await purgeTurn("local_message", accountId)).toBe(false);
  });
  it("restores a cancelled schedule paused, rejects the old job and purges only a new expired generation", async () => {
    const schedules = new PrismaScheduledMessagesRepository();
    const { accountId, userId } = actor;
    const chat = await addWhatsAppChat(dev, randomUUID() + "@lid", {
      name: "Ana",
    });
    const now = new Date();
    const at = new Date(+now + 3600000);
    const saved = await schedules.create(
      {
        accountId,
        chatId: chat.id,
        deviceId: dev.deviceId,
        author: { type: "user", userId },
        body: "Hello",
        cancelOnReply: false,
        scheduledAt: at,
      },
      20,
    );
    if (typeof saved === "string" || !saved) throw new Error("seed");
    const id = saved.id;
    expect(await schedules.cancel(accountId, id, now, null)).toBe(true);
    const target = (await repo.list(actor, { entity: "scheduled_message" }))
      .items[0]!;
    expect(target).toMatchObject({ id, label: "Hello", conflict: null });
    await repo.restore(actor, { target, dependents: [] });
    expect(await schedules.claimDueInternal(id, at, at)).toBeNull();
    expect(
      (await schedules.listOpenByChat(accountId, chat.id))[0]?.status,
    ).toBe("PAUSED");
    expect(
      await schedules.update(accountId, id, { body: "other" }, 20, now),
    ).toBe("not_editable");
    expect(await schedules.cancel(accountId, id, now, null)).toBe(true);
    await expect(
      repo.restore(actor, { target, dependents: [] }),
    ).rejects.toThrow();
    await prisma.$executeRaw`INSERT INTO crm_purge_pilot(account_id) VALUES (${accountId})`;
    expect(await purgeTurn("scheduled_message", accountId)).toBe(false);
    await prisma.$executeRaw`UPDATE chat SET deleted_at=now()-interval '721 hours' WHERE id=${chat.id} AND account_id=${accountId}`;
    expect(await purgeTurn("chat", accountId)).toBe(false);
    await prisma.$executeRaw`UPDATE scheduled_message SET deleted_at=now()-interval '720 hours' WHERE id=${id} AND account_id=${accountId}`;
    expect(await purgeTurn("scheduled_message", accountId)).toBe(true);
    expect(await purgeTurn("scheduled_message", accountId)).toBe(false);
    expect(await purgeTurn("chat", accountId)).toBe(true);
  });
  it("suspends a tag, restores the original links under a free name and purges only the expired generation", async () => {
    const { accountId: account_id } = actor;
    const tags = new PrismaTagsRepository();
    const create = (label: string) =>
      prisma.tag.create({ data: { account_id, label, color: "blue" } });
    const old = await create("Alta");
    await prisma.contact_tag.create({
      data: { account_id, tag_id: old.id, contact_id: contactId },
    });
    expect(await tags.delete(account_id, old.id)).toBe(true);
    expect(await tags.delete(account_id, old.id)).toBe(false);
    expect(await tags.findWithCount(account_id, old.id)).toBeNull();
    const replacement = await create("ALTA");
    expect(
      (await tags.findWithCount(account_id, replacement.id))?.contactCount,
    ).toBe(0);
    const target = (await repo.list(actor, { entity: "tag" })).items[0]!;
    expect(target.conflict).toBe("duplicate");
    await expect(
      repo.restore(actor, { target, dependents: [] }),
    ).rejects.toThrow("Restore conflict");
    await repo.restore(actor, { target, dependents: [], name: "Antiga" });
    expect((await tags.findWithCount(account_id, old.id))?.contactCount).toBe(
      1,
    );
    await tags.delete(account_id, old.id);
    await expect(
      repo.restore(actor, { target, dependents: [], name: "Antiga" }),
    ).rejects.toThrow("Unavailable");
    await prisma.$executeRaw`INSERT INTO crm_purge_pilot(account_id) VALUES (${account_id})`;
    expect(await purgeTurn("tag", account_id)).toBe(false);
  });
  it("publishes a field restored with a new name without replacing defaults or an earlier snapshot", async () => {
    const { accountId: account_id } = actor;
    const { id: template_id } = await prisma.custom_field_template.create({
      data: { account_id, name: "Test" },
    });
    const data = {
      account_id,
      template_id,
      label: "Label",
      position: 0,
      type: "NUMBER" as const,
      default_value: 0,
    };
    const { id } = await prisma.custom_field.create({ data });
    await expect(
      prisma.custom_field.create({ data: { ...data, label: "LABEL" } }),
    ).rejects.toMatchObject({ code: "P2002" });
    await prisma.custom_field.update({
      where: { id },
      data: { deleted_at: new Date() },
    });
    await prisma.custom_field.create({ data: { ...data, label: "LABEL" } });
    const [target] = (await repo.list(actor, { entity: "field" })).items;
    expect(target?.conflict).toBe("duplicate");
    await repo.restore(actor, {
      target: target!,
      dependents: [],
      name: "Original",
    });
    const version = await prisma.custom_field_template_version.findFirstOrThrow(
      { where: { account_id, template_id, number: 2 } },
    );
    expect(version.fields).toEqual([
      expect.objectContaining({ label: "LABEL" }),
      expect.objectContaining({ id, label: "Original" }),
    ]);
    expect(JSON.stringify(version.fields)).not.toContain("default");
    expect(
      (await prisma.custom_field.findUniqueOrThrow({ where: { id } }))
        .default_value,
    ).toBe(0);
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
