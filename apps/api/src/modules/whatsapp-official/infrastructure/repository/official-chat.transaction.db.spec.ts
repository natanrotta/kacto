import { PrismaContactsRepository } from "@modules/contacts/infrastructure/repository/prisma-contacts.repository";
import { prisma } from "@core/database/prisma/prisma-client";
import { inTransaction } from "@core/database/transaction";
import {
  identity,
  inbound,
  seedOfficial,
} from "@modules/whatsapp-official/test/official.seed";
import { noTestDatabase } from "@test/database";
import { resolveChat } from "./official-chat.transaction";
import { PrismaOfficialInboxRepository } from "./prisma-official-inbox.repository";

const at = (time: string): Date => new Date(`2026-01-01T${time}:00.000Z`);

describe.skipIf(noTestDatabase)("resolveChat (Postgres)", () => {
  const inbox = new PrismaOfficialInboxRepository();
  let device: Awaited<ReturnType<typeof seedOfficial>>;

  beforeEach(async () => {
    device = await seedOfficial();
  });
  afterEach(() => device.remove());

  const people = async () =>
    (
      await prisma.contact.findMany({
        where: { account_id: device.accountId, deleted_at: null },
        include: { identities: true },
        orderBy: { created_at: "asc" },
      })
    ).map((contact) =>
      contact.identities
        .map((i) => `${i.identifier_type}:${i.external_id}`)
        .sort(),
    );

  it("keeps a reassigned number with its latest owner even for a delayed first delivery", async () => {
    const send = (id: string | null, time: string) =>
      inbox.saveInbound(
        device,
        inbound(
          { ...identity(id, "5511999990000"), name: "Loja " + (id ?? "Atual") },
          { occurredAt: at(time) },
        ),
      );
    await send("BR.1", "12:00");
    await send("BR.2", "12:04");
    await send("BR.1", "12:02");
    await send("BR.3", "12:01");
    await send(null, "12:05");
    const current = await prisma.chat.findFirstOrThrow({
      where: {
        device_id: device.deviceId,
        contact: { identities: { some: { external_id: "BR.2" } } },
      },
      include: { messages: true, contact: { include: { identities: true } } },
    });
    expect(current.messages).toHaveLength(2);
    expect(current.contact?.identities.map((i) => i.external_id)).toContain(
      "5511999990000",
    );
    expect(await people()).toHaveLength(3);
    const repo = new PrismaContactsRepository();
    const filter = {
      tagMatch: "any",
      email: "any",
      limit: 20,
      search: "5511999990000",
    } as const;
    const seen = await repo.list(device.accountId, {
      ...filter,
      officialPhone: "+5511999990000",
    });
    expect(seen.contacts.map((c) => c.id)).toEqual([current.contact_id]);
    expect(seen.total).toBe(1);
    expect(seen.matchedOfficialPhone).toBe("+5511999990000");
    const crm = await repo.list(device.accountId, filter);
    expect(crm.contacts[0]?.id).not.toBe(current.contact_id);
    expect(crm.contacts[0]?.phone?.e164).toBe("+5511999990000");
  });

  it("keeps the handover when the current owner's conversation was deleted", async () => {
    const phone = "5511999990000";
    const send = (id: string, time: string) =>
      inbox.saveInbound(
        device,
        inbound(identity(id, phone), { occurredAt: at(time) }),
      );
    await send("BR.1", "12:00");
    await send("BR.2", "12:04");
    const where = {
      device_id: device.deviceId,
      contact: { identities: { some: { external_id: "BR.2" } } },
    };
    const deleted = await prisma.chat.updateMany({
      where,
      data: { deleted_at: new Date() },
    });
    expect(deleted.count).toBe(1);
    const owner = await prisma.chat.findFirstOrThrow({ where });
    const result = await new PrismaContactsRepository().list(device.accountId, {
      tagMatch: "any",
      email: "any",
      limit: 10,
      search: phone,
      officialPhone: "+" + phone,
    });
    expect(result.contacts.map((c) => c.id)).toEqual([owner.contact_id]);
    await send("BR.1", "12:02");
    expect(await people()).toEqual([
      ["BSUID:BR.1"],
      ["BSUID:BR.2", "PHONE:" + phone],
    ]);
    expect(
      await prisma.chat.count({ where: { ...where, deleted_at: null } }),
    ).toBe(0);
  });

  it("guards the account-wide phone even across independent businesses", async () => {
    const { accountId } = device;
    const official = await prisma.whatsapp_official_account.create({
      data: {
        account_id: accountId,
        waba_id: accountId,
        token_encrypted: "test",
        token_checked_at: new Date(),
      },
    });
    const other = await prisma.device.create({
      data: {
        account_id: accountId,
        type: "WHATSAPP_OFFICIAL",
        name: "Second",
        signing_secret: "test",
      },
    });
    await prisma.device_whatsapp_official.create({
      data: {
        device_id: other.id,
        account_id: accountId,
        official_account_id: official.id,
        phone_number_id: other.id,
        display_phone_number: "+55 11",
      },
    });
    const phone = "5511999990000";
    await inbox.saveInbound(
      device,
      inbound(identity("BR.new", phone), { occurredAt: at("12:04") }),
    );
    await inbox.saveInbound(
      { ...device, deviceId: other.id },
      inbound(identity("BR.old", phone), { occurredAt: at("12:01") }),
    );
    expect(await people()).toEqual([
      ["BSUID:BR.new", "PHONE:" + phone],
      ["BSUID:BR.old"],
    ]);
  });

  it("still enriches a phone-only profile with the first BSUID arriving late", async () => {
    const phone = "5511999990000";
    await inbox.saveInbound(
      device,
      inbound(identity(null, phone), { occurredAt: at("12:04") }),
    );
    await inbox.saveInbound(
      device,
      inbound(identity("BR.first", phone), { occurredAt: at("12:01") }),
    );
    expect(await people()).toEqual([["BSUID:BR.first", "PHONE:" + phone]]);
  });

  // As before 4c: a message older than what the chat heard last changes
  // nothing of who the person is.
  it("takes nothing from a late message that names a previous BSUID: no phone, no merge", async () => {
    await inbox.saveInbound(
      device,
      inbound(identity("BR.1", "5511"), { occurredAt: at("12:01") }),
    );
    await inbox.saveInbound(
      device,
      inbound(identity("BR.2", "5522"), { occurredAt: at("12:05") }),
    );
    const before = await people();
    const chat = await prisma.chat.findFirstOrThrow({
      where: {
        device_id: device.deviceId,
        contact: { identities: { some: { external_id: "BR.2" } } },
      },
    });

    const found = await inTransaction((tx) =>
      resolveChat(tx, device, identity("BR.2", "5511"), {
        seenAt: at("12:00"),
        previousBsuid: "BR.1",
      }),
    );

    expect(found).toBe(chat.id);
    expect(await people()).toEqual(before);
    expect(before).toEqual([
      ["BSUID:BR.1", "PHONE:5511"],
      ["BSUID:BR.2", "PHONE:5522"],
    ]);
  });
});
