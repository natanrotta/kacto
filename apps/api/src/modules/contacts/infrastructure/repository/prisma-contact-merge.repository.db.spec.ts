import { addWhatsAppChat } from "@test/chats";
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

describe.skipIf(noTestDatabase)("inbound identity review", () => {
  const repo = new PrismaContactMergeRepository();
  let dev: Awaited<ReturnType<typeof seedDevice>>;
  let actor: { accountId: string; userId: string };
  beforeEach(async () => {
    dev = await seedDevice();
    const { accountId } = dev;
    const user = await prisma.user.create({
      data: {
        account_id: accountId,
        name: "Operator",
        email: accountId + "@example.org",
        memberships: { create: { account_id: accountId, role: "ADMIN" } },
      },
    });
    actor = { accountId, userId: user.id };
  });
  afterEach(() => dev.remove());

  const hold = async (deviceId: string, phone: string, mid: string) => {
    const envelope = JSON.stringify({
      Chat: { JID: "123@lid", Phone: phone },
      WaID: mid,
      SenderJID: "123@lid",
      Type: "text",
      Content: "{}",
      Raw: "{}",
      HasMedia: false,
      IsForwarded: false,
      FromMe: false,
      Historic: false,
    });
    await prisma.$executeRaw`INSERT INTO inbound_review(device_id,account_id,type,external_id,reason,envelope,occurred_at)
      VALUES(${deviceId},${actor.accountId},'WHATSAPP',${mid},'identity_conflict',${envelope},now())`;
  };

  it("counts the whole pair while locking and recovering only one batch at a time", async () => {
    const phone = "5548991023381";
    const first = await addWhatsAppChat(dev, phone + "@s.whatsapp.net", {
      service_closed: true,
    });
    const second = await addWhatsAppChat(dev, "123@lid", {
      service_closed: true,
    });
    for (let i = 0; i < 55; i++) await hold(dev.deviceId, phone, `held-${i}`);
    const pair = { primary: first.contact_id!, secondary: second.contact_id! };
    const plan = await repo.preview(actor, pair);
    expect(plan).toMatchObject({ heldMessages: 50, remainingMessages: 5 });
    await repo.confirm(actor, {
      ...pair,
      revision: plan.revision,
      useSecondary: [],
    });
    expect(await repo.recover(actor, pair.primary)).toBe(5);
    expect(await repo.recover(actor, pair.primary)).toBe(0);
    expect(
      await prisma.chat.findFirst({
        where: { contact_id: pair.primary, deleted_at: null },
      }),
    ).toMatchObject({ service_closed: true });
  });

  it("recovers a first delivery on a second device after confirming the same pair", async () => {
    const { accountId } = dev;
    const phone = "5548991023381";
    const other = await prisma.device.create({
      data: {
        account_id: accountId,
        whatsapp: { create: {} },
        name: "second",
        signing_secret: "test",
      },
    });
    const first = await addWhatsAppChat(dev, phone + "@s.whatsapp.net", {
      service_closed: true,
    });
    const second = await addWhatsAppChat(dev, "123@lid", {
      service_closed: true,
    });
    await hold(other.id, phone, "B1");
    const pair = { primary: first.contact_id!, secondary: second.contact_id! };
    expect(
      await prisma.inbound_review.findFirst({
        where: { account_id: accountId },
      }),
    ).toMatchObject({
      strong_contact_id: pair.secondary,
      phone_contact_id: pair.primary,
    });
    const plan = await repo.preview(actor, pair);
    expect(plan.heldMessages).toBe(1);
    await repo.confirm(actor, {
      ...pair,
      revision: plan.revision,
      useSecondary: [],
    });
    expect(
      await prisma.chat.findFirst({
        where: { account_id: accountId, device_id: other.id },
        include: { messages: true },
      }),
    ).toMatchObject({
      jid: "123@lid",
      contact_id: pair.primary,
      messages: [{ wa_message_id: "B1" }],
    });
  });

  it.each([true, false])(
    "checks the history of a held pair before legacy recovery (handover %s)",
    async (changed) => {
      const { accountId, deviceId } = dev;
      const phone = "5548991023381";
      const lid = await addWhatsAppChat(dev, "123@lid", {
        service_closed: true,
      });
      const number = await addWhatsAppChat(dev, phone + "@s.whatsapp.net", {
        service_closed: true,
      });
      const pair = { primary: lid.contact_id!, secondary: number.contact_id! };
      await hold(deviceId, phone, "old");
      // Model a delivery retained before the migration, then a separate human merge.
      await prisma.$executeRaw`UPDATE inbound_review SET strong_contact_id=NULL,phone_contact_id=NULL,
      reason='legacy_test' WHERE account_id=${accountId}`;
      if (changed) {
        const address = await prisma.messaging_identity.findFirstOrThrow({
          where: { account_id: accountId, identifier_type: "PHONE" },
        });
        await prisma.contact_merge.create({
          data: {
            account_id: accountId,
            from_contact_id: "previous",
            into_contact_id: pair.secondary,
            kind: "HANDOVER",
            identity_ids: [address.id],
            chat_ids: [],
            merged_chat_ids: [],
          },
        });
      }
      const plan = await repo.preview(actor, pair);
      await repo.confirm(actor, {
        ...pair,
        revision: plan.revision,
        useSecondary: [],
      });
      await prisma.$executeRaw`UPDATE inbound_review SET reason='identity_conflict' WHERE account_id=${accountId}`;
      expect(await repo.recover(actor, pair.primary)).toBe(changed ? 0 : 1);
      expect(await repo.recover(actor, pair.primary)).toBe(0);
      expect(
        await prisma.message.count({
          where: { account_id: accountId, wa_message_id: "old" },
        }),
      ).toBe(changed ? 0 : 1);
    },
  );

  it("cannot approve an unrelated merge by editing a phone after the hold", async () => {
    const { accountId, deviceId } = dev;
    const first = await addWhatsAppChat(dev, "123@lid");
    const phone = "5548991023381";
    const number = await prisma.phone.create({
      data: {
        account_id: accountId,
        e164: "+" + phone,
        owner_type: "CONTACT",
        country_code: "55",
        national_number: phone.slice(2),
      },
    });
    const other = await prisma.contact.create({
      data: {
        account_id: accountId,
        phone_id: number.id,
        name: "Other",
        source: "MANUAL",
      },
    });
    await hold(deviceId, phone, "held");
    await prisma.contact.update({
      where: { id: other.id },
      data: { phone_id: null },
    });
    await prisma.contact.update({
      where: { id: first.contact_id! },
      data: { phone_id: number.id },
    });
    const extra = await prisma.contact.create({
      data: { account_id: accountId, name: "Extra", source: "MANUAL" },
    });
    const pair = { primary: first.contact_id!, secondary: extra.id };
    const { revision } = await repo.preview(actor, pair);
    await repo.confirm(actor, { ...pair, revision, useSecondary: [] });
    expect(await repo.recover(actor, pair.primary)).toBe(0);
    expect(
      await prisma.inbound_review.count({ where: { account_id: accountId } }),
    ).toBe(1);
  });

  it("refuses a pair with distinct LIDs even when both services are closed", async () => {
    const first = await addWhatsAppChat(dev, "111@lid", {
      service_closed: true,
    });
    const second = await addWhatsAppChat(dev, "222@lid", {
      service_closed: true,
    });
    await expect(
      repo.preview(actor, {
        primary: first.contact_id!,
        secondary: second.contact_id!,
      }),
    ).rejects.toMatchObject({
      statusCode: 409,
      details: { reason: "differentIdentities" },
    });
  });

  it("joins closed chats and recovers the exact held inbound once, with its reply and event", async () => {
    const { accountId, deviceId } = dev;
    const phone = "5548991023381";
    const first = await addWhatsAppChat(dev, phone + "@s.whatsapp.net");
    const second = await addWhatsAppChat(dev, "123@lid");
    const pair = { primary: first.contact_id!, secondary: second.contact_id! };
    const original = await prisma.message.create({
      data: {
        account_id: accountId,
        device_id: deviceId,
        chat_id: first.id,
        wa_message_id: "original",
        type: "INBOUND",
        content_type: "text",
        content: "{}",
        occurred_at: new Date(),
      },
    });
    const content = JSON.stringify({ text: "private" });
    const envelope = JSON.stringify({
      Chat: { JID: second.jid, Phone: phone },
      WaID: "held",
      SenderJID: second.jid,
      Type: "text",
      Content: content,
      Raw: "{}",
      ReplyToWaID: "original",
      HasMedia: false,
      IsForwarded: false,
      FromMe: false,
      Historic: false,
    });
    await prisma.$executeRaw`INSERT INTO inbound_review(device_id,account_id,type,external_id,reason,envelope,occurred_at)
      VALUES(${deviceId},${accountId},'WHATSAPP','held','identity_conflict',${envelope},now())`;
    await expect(repo.preview(actor, pair)).rejects.toMatchObject({
      statusCode: 409,
      details: { reason: "openChats" },
    });
    await expect(
      repo.recover({ ...actor, userId: accountId }, pair.primary),
    ).rejects.toMatchObject({ statusCode: 403 });
    await expect(repo.recover(actor, pair.primary)).resolves.toBe(0);
    await prisma.chat.updateMany({
      where: { account_id: accountId },
      data: { service_closed: true },
    });
    await hold(deviceId, phone, "synced");
    await prisma.message.create({
      data: {
        account_id: accountId,
        device_id: deviceId,
        chat_id: second.id,
        type: "INBOUND",
        content_type: "text",
        content: "{}",
        occurred_at: new Date(),
        wa_message_id: "synced",
      },
    });
    const preview = await repo.preview(actor, pair);
    expect(preview).toMatchObject({ joinedChats: 1, heldMessages: 2 });
    expect(JSON.stringify(preview)).not.toContain("private");
    await repo.confirm(actor, {
      ...pair,
      revision: preview.revision,
      useSecondary: [],
    });
    expect(await repo.recover(actor, pair.primary)).toBe(0);
    expect(
      await prisma.chat.findMany({ where: { account_id: accountId } }),
    ).toMatchObject([{ id: second.id, contact_id: pair.primary }]);
    expect(
      await prisma.message.findMany({
        where: { account_id: accountId, wa_message_id: "held" },
      }),
    ).toMatchObject([
      { chat_id: second.id, content, reply_to_message_id: original.id },
    ]);
    expect(
      await prisma.message.count({
        where: { account_id: accountId, wa_message_id: "synced" },
      }),
    ).toBe(1);
    expect(
      await prisma.device_event.count({
        where: { device_id: deviceId, type: "message.received" },
      }),
    ).toBe(1);
    expect(
      await prisma.$queryRaw`SELECT external_id FROM inbound_review WHERE account_id=${accountId}`,
    ).toEqual([]);
  });
});
