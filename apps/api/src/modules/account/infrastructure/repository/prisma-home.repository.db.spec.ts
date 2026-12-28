import { prisma } from "@core/database/prisma/prisma-client";
import {
  noTestDatabase,
  seedDevice,
  seedOfficialDevice,
  type SeededDevice,
} from "@test/database";
import { PrismaHomeRepository } from "./prisma-home.repository";

describe.skipIf(noTestDatabase)("Home overview (Postgres)", () => {
  const home = new PrismaHomeRepository();
  const now = new Date("2026-04-01T02:00:00Z");
  const window = () => home.period("America/New_York", now);
  let account: SeededDevice;
  let other: Awaited<ReturnType<typeof seedOfficialDevice>>;
  beforeEach(async () => {
    [account, other] = await Promise.all([seedDevice(), seedOfficialDevice()]);
  });
  afterEach(() => Promise.all([account.remove(), other.remove()]));

  it("uses local days across DST, excludes deleted contacts and separates the total from growth", async () => {
    const period = await window();
    expect(period.days).toHaveLength(30);
    expect(period.days[0]).toBe("2026-03-02");
    expect(period.days[29]).toBe("2026-03-31");
    expect(period.from).toEqual(new Date("2026-03-02T05:00:00Z"));
    const contact = {
      account_id: account.accountId,
      name: "Demo",
      source: "MANUAL" as const,
      created_at: period.from,
    };
    await prisma.contact.createMany({
      data: [
        contact,
        { ...contact, created_at: new Date(period.from.getTime() - 1) },
        { ...contact, created_at: new Date(now.getTime() - 1) },
        { ...contact, deleted_at: now },
        { ...contact, account_id: other.accountId },
      ],
    });
    const contacts = await home.contacts(account.accountId, period);
    expect(contacts.total).toBe(3);
    expect(contacts.created).toEqual([1, ...Array(28).fill(0), 1]);
  });

  it("respects channel access and counts only active approvals from this account", async () => {
    await prisma.device_whatsapp.update({
      where: { device_id: account.deviceId },
      data: { status: "CONNECTED" },
    });
    expect(await home.devices(account.accountId, ["WHATSAPP"])).toEqual({
      total: 1,
      connected: 1,
    });
    expect(await home.devices(account.accountId, ["INSTAGRAM"])).toEqual({
      total: 0,
      connected: 0,
    });
    await prisma.message_template.createMany({
      data: ["APPROVED", "APPROVED", "REJECTED"].map((status, index) => ({
        official_account_id: other.officialAccountId,
        meta_template_id: String(index),
        name: "Sample",
        language: "pt_BR",
        category: "UTILITY",
        parameter_format: "POSITIONAL",
        components: [],
        status,
        removed_at: index === 1 ? now : null,
      })),
    });
    expect(await home.approvedTemplates(account.accountId)).toBe(0);
    expect(await home.approvedTemplates(other.accountId)).toBe(1);
  });

  it("distinguishes open deals from wins and counts opens in the sent cohort", async () => {
    const period = await window();
    const account_id = account.accountId;
    const contact = await prisma.contact.create({
      data: { account_id, name: "Demo", source: "MANUAL" },
    });
    const group = await prisma.pipeline_group.create({
      data: {
        account_id,
        name: "Group",
        emoji: "A",
        color: "blue",
        position: 0,
      },
    });
    const pipeline = await prisma.pipeline.create({
      data: { account_id, group_id: group.id, name: "Sales", position: 0 },
    });
    const stage = await prisma.pipeline_stage.create({
      data: {
        account_id,
        pipeline_id: pipeline.id,
        name: "Exit",
        kind: "EXIT",
        color: "blue",
        position: 1,
      },
    });
    const entry = await prisma.pipeline_stage.create({
      data: {
        account_id,
        pipeline_id: pipeline.id,
        name: "Entry",
        kind: "ENTRY",
        color: "blue",
        position: 0,
      },
    });
    const deal = {
      account_id,
      contact_id: contact.id,
      pipeline_id: pipeline.id,
      stage_id: stage.id,
      closed_at: period.from,
      value_cents: 250050,
    };
    await prisma.deal.createMany({
      data: [
        { ...deal, position: "a1", status: "WON" },
        { ...deal, position: "a2", status: "LOST" },
        {
          ...deal,
          position: "a3",
          status: "OPEN",
          stage_id: entry.id,
          closed_at: null,
        },
      ],
    });
    const result = await home.pipeline(account_id, period);
    expect(result.open).toBe(1);
    expect(result.won[0]).toEqual({ count: 1, valueCents: 250050 });
    expect((await home.pipeline(other.accountId, period)).open).toBe(0);

    const template = await prisma.email_template.create({
      data: { account_id, name: "Demo", subject: "Test", html: "<p>Hi</p>" },
    });
    const campaign = await prisma.email_campaign.create({
      data: { account_id, template_id: template.id, name: "Demo" },
    });
    await prisma.email_campaign_recipient.create({
      data: {
        account_id,
        campaign_id: campaign.id,
        contact_id: contact.id,
        email: "demo@example.com",
        status: "DELIVERED",
        sent_at: period.from,
        delivered_at: period.from,
        opened_at: now,
      },
    });
    expect((await home.email(account_id, period))[0]).toEqual({
      sent: 1,
      delivered: 1,
      opened: 1,
    });
    expect((await home.email(other.accountId, period))[0]).toEqual({
      sent: 0,
      delivered: 0,
      opened: 0,
    });
  });
});
