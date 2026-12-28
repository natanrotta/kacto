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
    const custom = await home.period("America/New_York", now, {
      from: "2026-03-08",
      to: "2026-03-08",
    });
    expect(custom.to.getTime() - custom.from.getTime()).toBe(23 * 3600000);
    expect(await home.contacts(account.accountId, custom)).toEqual({
      total: 3,
      created: [0],
    });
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

  it("counts all outstanding requests separately from recent agent activity", async () => {
    const period = await window();
    const account_id = account.accountId;
    const agent = await prisma.agent.create({
      data: { account_id, name: "Ana", key: "ana", source: "MCP" },
    });
    await prisma.agent.create({
      data: {
        account_id,
        name: "Old",
        key: "old",
        source: "MCP",
        deleted_at: now,
      },
    });
    const request = {
      account_id,
      agent_id: agent.id,
      kind: "create_contact",
      code: "AB23",
      mode: "APPROVAL" as const,
      title: "Demo",
    };
    await prisma.ai_action.createMany({
      data: [
        {
          ...request,
          status: "HANDOFF_OPEN",
          mode: "HANDOFF",
          created_at: new Date(0),
        },
        { ...request, status: "UNCONFIRMED", created_at: period.from },
        {
          ...request,
          status: "EXECUTING",
          created_at: new Date("2026-03-25T03:59:59Z"),
        },
        {
          ...request,
          status: "PENDING",
          created_at: new Date("2026-03-25T04:00:00Z"),
        },
      ],
    });
    const ai = await home.ai(account_id, period);
    expect(ai.agents).toEqual([
      {
        id: agent.id,
        name: "Ana",
        color: 0,
        active: true,
        paused: false,
        actions: [1, ...Array(21).fill(0), 1, 1, ...Array(6).fill(0)],
        pending: 3,
      },
    ]);
    expect(
      (await home.ai(account_id, period, other.accountId)).pending,
    ).toEqual([]);
    expect(ai.pending.map((row) => row.status)).toEqual([
      "handoff_open",
      "unconfirmed",
      "pending",
    ]);
    expect(await home.ai(other.accountId, period)).toEqual({
      agents: [],
      pending: [],
    });
  });

  it("shows only the next scheduled campaigns, ordered and with their saved audience", async () => {
    const account_id = account.accountId;
    const { id: template_id } = await prisma.email_template.create({
      data: { account_id, name: "Demo", subject: "Test", html: "<p>Hi</p>" },
    });
    const { id: contact_id } = await prisma.contact.create({
      data: { account_id, name: "Demo", source: "MANUAL" },
    });
    for (const n of [4, 1, -1, 2, 3, 5]) {
      await prisma.email_campaign.create({
        data: {
          account_id,
          template_id,
          name: String(n),
          status: "SCHEDULED",
          scheduled_at: new Date(now.getTime() + n * 60_000),
          subject: "Test",
          html: "<p>Hi</p>",
          recipients: { create: { contact_id, email: "test@example.com" } },
        },
      });
    }
    await prisma.email_campaign.create({
      data: { account_id, template_id, name: "Draft" },
    });
    const result = await home.campaigns(account_id, now);
    expect(result.total).toBe(5);
    expect(result.upcoming.map((item) => item.name)).toEqual([
      "1",
      "2",
      "3",
      "4",
    ]);
    expect(result.upcoming[0]).toMatchObject({
      scheduledAt: "2026-04-01T02:01:00.000Z",
      recipients: 1,
    });
    expect(await home.campaigns(other.accountId, now)).toEqual({
      total: 0,
      upcoming: [],
    });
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
    const owner = await prisma.agent.create({
      data: { account_id, name: "Lia", key: "lia", source: "MCP" },
    });
    const deal = {
      assignee_agent_id: owner.id,
      account_id,
      contact_id: contact.id,
      pipeline_id: pipeline.id,
      stage_id: stage.id,
      closed_at: period.from,
      created_at: new Date(period.from.getTime() - 1),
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
          created_at: period.from,
          stage_entered_at: new Date(now.getTime() - 1),
        },
      ],
    });
    const result = await home.pipeline(account_id, period);
    expect(result.open).toBe(1);
    expect(result.lost[0]).toBe(1);
    expect(result.created[0]).toEqual({ count: 1, valueCents: 250050 });
    expect(result.won[0]).toEqual({ count: 1, valueCents: 250050 });
    expect((await home.pipeline(other.accountId, period)).open).toBe(0);

    await prisma.deal.createMany({
      data: [3, 4, 6, 7, 8, 9].map((age) => ({
        ...deal,
        position: "b" + age,
        stage_id: entry.id,
        closed_at: null,
        value_cents: null,
        stage_entered_at: new Date(now.getTime() - age * 86_400_000),
      })),
    });
    const board = await home.pipeline(account_id, period);
    expect(board.open).toBe(7);
    expect(board.owners).toEqual([{ id: owner.id, name: "Lia" }]);
    const filtered = await home.pipeline(account_id, period, {
      pipelineId: pipeline.id,
      assignee: owner.id,
      stageId: entry.id,
      minDays: "7",
    });
    expect(filtered.open).toBe(3);
    expect(filtered.oldest).toHaveLength(3);
    expect(filtered.won[0]?.count).toBe(1);
    expect(
      (await home.pipeline(account_id, period, { assignee: "none" })).open,
    ).toBe(0);
    expect(
      (await home.pipeline(account_id, period, { pipelineId: other.accountId }))
        .won[0]?.count,
    ).toBe(0);
    expect(board.stages).toEqual([
      expect.objectContaining({
        name: "Entry",
        pipelineName: "Sales",
        valueCents: 250050,
        count: 7,
        warning: 3,
        critical: 3,
      }),
    ]);
    expect(board.oldest.map((item) => Date.parse(item.enteredAt))).toEqual(
      [9, 8, 7, 6, 4].map((age) => now.getTime() - age * 86_400_000),
    );
    expect(board.oldest[0]).toMatchObject({
      contactName: "Demo",
      assignee: { type: "agent", id: owner.id, name: "Lia", color: 0 },
      stageId: entry.id,
      valueCents: null,
    });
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
