import { randomUUID } from "node:crypto";
import { appendAccountEvents } from "@core/database/append-account-event";
import { prisma } from "@core/database/prisma/prisma-client";
import { SYSTEM_ORIGIN } from "@modules/activity/domain/value-object/actor";
import { PrismaAccountEventsRepository } from "@modules/activity/infrastructure/repository/prisma-account-events.repository";
import type { PipelineStage } from "@modules/pipeline/domain/entity/pipeline-stage.entity";
import { noTestDatabase } from "@test/database";
import { PrismaPipelineAnalytics } from "./prisma-pipeline-analytics";
import { PrismaDealsRepository } from "./prisma-deals.repository";
import { PrismaPipelineGroupsRepository } from "./prisma-pipeline-groups.repository";
import { PrismaPipelinesRepository } from "./prisma-pipelines.repository";

describe.skipIf(noTestDatabase)("pipeline reports (Postgres)", () => {
  const groups = new PrismaPipelineGroupsRepository();
  const pipelines = new PrismaPipelinesRepository();
  const deals = new PrismaDealsRepository();
  const events = new PrismaAccountEventsRepository();

  let accountId: string;
  let otherAccountId: string;
  let pipelineId: string;
  let base: PipelineStage;
  let done: PipelineStage;
  let contactId: string;

  const day = (n: number) => new Date(Date.UTC(2026, 0, n, 12));
  const period = { from: day(1), to: day(31) };

  const setup = async (account: string) => {
    const group = await groups.create(account, {
      name: "Geral",
      color: "gray",
      emoji: "🚀",
    });
    const created = await pipelines.create(account, {
      groupId: group.id,
      name: "Inbound",
    });
    const contact = await prisma.contact.create({
      data: { account_id: account, name: "Ana", source: "MANUAL" },
    });
    return { ...created, contactId: contact.id };
  };

  /** A deal created on `createdOn`, closed when asked. */
  const deal = async (
    valueCents: number | null,
    createdOn: Date,
    close?: { status: "WON" | "LOST"; reason?: string; on: Date },
  ) => {
    const created = (await deals.create(accountId, {
      pipelineId,
      stageId: base.id,
      contactId,
      tagIds: [],
      valueCents,
    }))!;
    await prisma.deal.update({
      where: { id: created.id },
      data: { created_at: createdOn },
    });
    if (close) {
      await deals.changeStatus(
        accountId,
        created.id,
        { status: close.status, lostReason: close.reason ?? null },
        close.on,
      );
    }
    return created;
  };

  const moved = (
    dealId: string,
    from: { id: string; name: string },
    to: { id: string; name: string },
    on: Date,
    account = accountId,
  ) =>
    prisma.$transaction((tx) =>
      appendAccountEvents(tx, {
        accountId: account,
        dealId,
        contactId,
        type: "deal.stage_moved",
        origin: SYSTEM_ORIGIN,
        payload: {
          fromStageId: from.id,
          fromStageName: from.name,
          toStageId: to.id,
          toStageName: to.name,
        },
        occurredAt: on,
      }),
    );

  beforeEach(async () => {
    accountId = (await prisma.account.create({ data: { name: "db spec" } })).id;
    otherAccountId = (await prisma.account.create({ data: { name: "other" } }))
      .id;
    const world = await setup(accountId);
    pipelineId = world.pipeline.id;
    [base, done] = world.stages as [PipelineStage, PipelineStage];
    contactId = world.contactId;
  });

  afterEach(async () => {
    await prisma.account.deleteMany({
      where: { id: { in: [accountId, otherAccountId] } },
    });
  });

  it("caps loss reasons per pipeline and preserves null and overflow totals separately", async () => {
    for (const reason of ["A", "B", "C", "D", "D"])
      await deal(100, day(1), { status: "LOST", on: day(2), reason });
    await deal(300, day(1), { status: "LOST", on: day(2) });
    const { closed } = await deals.report(
      accountId,
      period,
      undefined,
      [pipelineId],
      2,
    );
    expect(closed).toHaveLength(3);
    expect(closed).toEqual(
      expect.arrayContaining([
        {
          pipelineId,
          status: "LOST",
          lostReason: null,
          deals: 1,
          valueCents: 300,
        },
        {
          pipelineId,
          status: "LOST",
          lostReason: "D",
          deals: 2,
          valueCents: 200,
        },
        {
          pipelineId,
          status: "LOST",
          lostReason: null,
          overflow: true,
          deals: 3,
          valueCents: 300,
        },
      ]),
    );
  });

  it("keeps cohort totals across overlapping tags and only includes visible deals", async () => {
    const analytics = new PrismaPipelineAnalytics();
    const won = await deal(100, day(1), { status: "WON", on: day(2) });
    await deal(null, day(12));
    await deal(null, day(31));
    const query = { ...period, accountId, pipelineId };
    for (const label of ["North", "Wholesale"]) {
      const tag = await prisma.tag.create({
        data: { account_id: accountId, label, color: "blue" },
      });
      await prisma.deal_tag.create({
        data: { deal_id: won.id, account_id: accountId, tag_id: tag.id },
      });
      await prisma.contact_tag.create({
        data: { contact_id: contactId, account_id: accountId, tag_id: tag.id },
      });
    }
    const first = await analytics.conversion(
      { ...query, groupBy: "dealTag" },
      1,
    );
    expect(first.total).toEqual({ created: 2, won: 1, lost: 0, open: 1 });
    const rest = await analytics.conversion(
      { ...query, groupBy: "dealTag" },
      10,
      first.groups[0]!.key,
    );
    expect(rest.total).toEqual(first.total);
    expect([...first.groups, ...rest.groups].map((g) => g.won)).toEqual([
      1, 1, 0,
    ]);
    expect(
      (
        await analytics.conversion({ ...query, groupBy: "contactTag" }, 10)
      ).groups.map((g) => g.created),
    ).toEqual([2, 2]);
    expect(
      (await analytics.conversion({ ...query, groupBy: "source" }, 10)).groups,
    ).toMatchObject([{ key: "MANUAL", created: 2 }]);
    expect(
      (
        await analytics.conversion(
          { ...query, accountId: otherAccountId, groupBy: "source" },
          10,
        )
      ).total.created,
    ).toBe(0);
  });

  it("pairs exits with an earlier entry across the period, excludes unknown entries and separates open age", async () => {
    const analytics = new PrismaPipelineAnalytics();
    const closed = await deal(10, day(0), { status: "WON", on: day(2) });
    const live = await deal(10, day(5));
    const log = { accountId, pipelineId, origin: SYSTEM_ORIGIN };
    await prisma.$transaction((tx) =>
      appendAccountEvents(tx, [
        {
          ...log,
          dealId: closed.id,
          type: "deal.created",
          occurredAt: day(0),
          payload: {
            pipelineId,
            pipelineName: "Sales",
            stageId: base.id,
            stageName: base.name,
          },
        },
        {
          ...log,
          dealId: closed.id,
          type: "deal.won",
          occurredAt: day(2),
          payload: {},
        },
        {
          ...log,
          dealId: live.id,
          type: "deal.lost",
          occurredAt: day(4),
          payload: { reason: null },
        },
        {
          ...log,
          dealId: live.id,
          type: "deal.won",
          occurredAt: day(31),
          payload: {},
        },
      ]),
    );
    const result = await analytics.stageTime({
      ...period,
      pipelineId,
      accountId,
    });
    expect(result).toMatchObject({
      unmatchedExits: 1,
      stages: [
        {
          stageId: base.id,
          exits: 1,
          won: 1,
          open: 1,
          medianSeconds: 172800,
          p90Seconds: 172800,
        },
      ],
    });
    expect(
      (
        await analytics.stageTime({
          ...period,
          pipelineId,
          accountId: otherAccountId,
        })
      ).stages,
    ).toEqual([]);
  });

  it("counts the open deals now and what was created and closed in the period", async () => {
    await deal(10_000, day(2));
    await deal(null, day(3));
    await deal(50_000, day(4), { status: "WON", on: day(10) });
    await deal(20_000, day(5), {
      status: "LOST",
      reason: "Preço",
      on: day(11),
    });
    await deal(5_000, day(5), { status: "LOST", reason: "Preço", on: day(12) });
    await deal(1_000, day(6), { status: "LOST", on: day(12) });
    await deal(99_000, new Date(Date.UTC(2025, 11, 1)), {
      status: "WON",
      on: new Date(Date.UTC(2025, 11, 20)),
    });
    await deal(77_000, day(7), {
      status: "LOST",
      reason: "Preço",
      on: day(31),
    });
    // Another account's deals are never read.
    const theirs = await setup(otherAccountId);
    await deals.create(otherAccountId, {
      pipelineId: theirs.pipeline.id,
      stageId: theirs.stages[0]!.id,
      contactId: theirs.contactId,
      tagIds: [],
      valueCents: 1,
    });

    const report = await deals.report(accountId, period);
    expect(
      await pipelines.countOwned(accountId, [pipelineId, theirs.pipeline.id]),
    ).toBe(1);
    expect(await pipelines.reportPipelines(accountId, 1)).toEqual({
      items: [{ id: pipelineId, name: "Inbound" }],
      total: 1,
    });
    const compact = await deals.report(accountId, period, undefined, []);
    expect(compact.open).toEqual([
      { pipelineId: null, stageId: null, deals: 2, valueCents: 10000 },
    ]);
    expect(compact.created).toEqual([{ pipelineId: null, deals: 7 }]);
    expect(compact.closed).toHaveLength(2);
    expect(compact.closed).toContainEqual({
      pipelineId: null,
      status: "LOST",
      lostReason: null,
      deals: 3,
      valueCents: 26000,
    });
    expect(
      await deals.report(accountId, period, undefined, [pipelineId]),
    ).toMatchObject({
      open: report.open,
      closed: expect.arrayContaining(report.closed),
      created: report.created,
    });
    const selected = await deals.report(accountId, period, pipelineId);
    expect(selected).toEqual({
      ...report,
      closed: expect.arrayContaining(report.closed),
    });
    expect(selected.closed).toHaveLength(report.closed.length);
    expect(await deals.report(accountId, period, theirs.pipeline.id)).toEqual({
      open: [],
      created: [],
      closed: [],
    });

    expect(report.open).toEqual([
      { pipelineId, stageId: base.id, deals: 2, valueCents: 10_000 },
    ]);
    expect(report.created).toEqual([{ pipelineId, deals: 7 }]);
    expect(
      [...report.closed].sort((a, b) => b.valueCents - a.valueCents),
    ).toEqual([
      {
        pipelineId,
        status: "WON",
        lostReason: null,
        deals: 1,
        valueCents: 50_000,
      },
      {
        pipelineId,
        status: "LOST",
        lostReason: "Preço",
        deals: 2,
        valueCents: 25_000,
      },
      {
        pipelineId,
        status: "LOST",
        lostReason: null,
        deals: 1,
        valueCents: 1_000,
      },
    ]);
  });

  it("lists only the agent's open deals in global stage age order", async () => {
    const agent = await prisma.agent.create({
      data: {
        account_id: accountId,
        key: "agent",
        name: "Agent",
        source: "DASHBOARD",
        color: 0,
      },
    });
    const recent = await deal(1, day(2));
    const other = await pipelines.create(accountId, {
      groupId: (await pipelines.findById(accountId, pipelineId))!.groupId,
      name: "Other",
    });
    const oldest = (await deals.create(accountId, {
      pipelineId: other.pipeline.id,
      stageId: other.stages[0]!.id,
      contactId,
      tagIds: [],
    }))!;
    const closed = await deal(4, day(4), { status: "LOST", on: day(6) });
    await deal(5, day(5));
    for (const [i, row] of [closed, oldest, recent].entries()) {
      await prisma.deal.update({
        where: { id: row.id },
        data: { assignee_agent_id: agent.id, stage_entered_at: day(i + 1) },
      });
    }
    expect(
      (await deals.listOpenByAgent(accountId, agent.id, 1)).map((d) => d.id),
    ).toEqual([oldest.id]);
    expect(
      (await deals.listOpenByAgent(accountId, agent.id, 10)).map((d) => d.id),
    ).toEqual([oldest.id, recent.id]);
    expect(await deals.listOpenByAgent(otherAccountId, agent.id, 1)).toEqual(
      [],
    );
  });

  it("answers an account with no deal", async () => {
    expect(await deals.report(accountId, period)).toEqual({
      open: [],
      closed: [],
      created: [],
    });
  });

  it("counts each deal once per move of the period, the most frequent first", async () => {
    const [d1, d2, d3] = [randomUUID(), randomUUID(), randomUUID()];
    await moved(d1, base, done, day(2));
    await moved(d1, base, done, day(3));
    await moved(d2, { id: base.id, name: "Nome novo" }, done, day(4));
    await moved(d3, done, base, day(5));
    await moved(randomUUID(), base, done, day(31));
    await moved(randomUUID(), base, done, day(6), otherAccountId);

    expect(await events.countStageMoves(accountId, period, 10)).toEqual([
      {
        fromStageId: base.id,
        fromStageName: "Nome novo",
        toStageId: done.id,
        toStageName: done.name,
        deals: 2,
      },
      {
        fromStageId: done.id,
        fromStageName: done.name,
        toStageId: base.id,
        toStageName: base.name,
        deals: 1,
      },
    ]);
    expect(
      await events.countStageMoves(accountId, period, 10, [base.id]),
    ).toEqual([]);
    expect(
      await events.countStageMoves(accountId, period, 10, [base.id, done.id]),
    ).toHaveLength(2);
    expect(await events.countStageMoves(accountId, period, 1)).toHaveLength(1);
  });
});
