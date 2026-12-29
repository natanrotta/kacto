import { availableCapacity } from "@test/work-capacity";
import { InMemoryAccountEventsRepository } from "@modules/activity/test/in-memory-account-events.repository";
import { boardWorld } from "@modules/pipeline/test/pipeline-world";
import { ErrorCodes } from "@shared/error/error-codes";
import {
  GetPipelineReportUseCase,
  PIPELINE_REPORT_MAX_PIPELINES,
} from "./get-pipeline-report.use-case";

const day = (n: number) => new Date(Date.UTC(2026, 0, n, 12));
const period = { from: day(1), to: day(31) };

const setup = async () => {
  const world = await boardWorld();
  const events = new InMemoryAccountEventsRepository();
  let sequence = 0;
  /** A deal of the pipeline, created on `createdOn`. */
  const deal = async (
    valueCents: number | null,
    createdOn: Date,
    close?: { status: "WON" | "LOST"; reason?: string | null; on: Date },
  ) => {
    const created = (await world.deals.create("a", {
      pipelineId: world.pipelineId,
      stageId: world.base.id,
      contactId: "c1",
      tagIds: [],
      valueCents,
    }))!;
    world.deals.rows.set(created.id, {
      ...world.deals.rows.get(created.id)!,
      createdAt: createdOn,
    });
    if (close) {
      await world.deals.changeStatus(
        "a",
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
    accountId = "a",
  ) =>
    events.seed({
      id: `e-${sequence++}`,
      accountId,
      dealId,
      contactId: "c1",
      type: "deal.stage_moved",
      origin: { actor: null, source: "dashboard" },
      payload: {
        fromStageId: from.id,
        fromStageName: from.name,
        toStageId: to.id,
        toStageName: to.name,
      },
      occurredAt: on,
    });
  return {
    ...world,
    events,
    deal,
    moved,
    sut: new GetPipelineReportUseCase(
      availableCapacity,
      world.pipelines,
      world.stages,
      world.deals,
      events,
    ),
  };
};

describe("GetPipelineReportUseCase", () => {
  it("reports the full loss total without displaying the overflow as a reason", async () => {
    const { sut, deals, pipelineId } = await setup();
    const loss = {
      pipelineId,
      status: "LOST" as const,
      deals: 1,
      valueCents: 100,
    };
    vi.spyOn(deals, "report").mockResolvedValue({
      open: [],
      created: [],
      closed: [
        ...Array.from({ length: 20 }, (_, i) => ({
          ...loss,
          lostReason: String(i),
        })),
        {
          ...loss,
          lostReason: null,
          overflow: true,
          deals: 200,
          valueCents: 20000,
        },
      ],
    });
    const report = await sut.execute("a", period);
    expect(report.lost).toEqual({ deals: 220, valueCents: 22000 });
    const first = report.pipelines[0]!;
    expect(first.lost).toEqual(report.lost);
    expect(first.lostReasonsTruncated).toBe(true);
    expect(first.lostReasons).toHaveLength(20);
    expect(first.lostReasons.every((row) => row.reason !== null)).toBe(true);
  });

  it("describes the open deals per stage and what closed in the period", async () => {
    const { sut, deal, base, done, pipelineId } = await setup();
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
    // Created and closed outside the period.
    await deal(99_000, new Date(Date.UTC(2025, 11, 1)), {
      status: "WON",
      on: new Date(Date.UTC(2025, 11, 20)),
    });
    await deal(77_000, day(7), {
      status: "LOST",
      reason: "Preço",
      on: day(31),
    });

    const report = await sut.execute("a", period);

    expect(report).toEqual({
      from: period.from.toISOString(),
      to: period.to.toISOString(),
      won: { deals: 1, valueCents: 50_000 },
      lost: { deals: 3, valueCents: 26_000 },
      hasMore: false,
      pipelineCount: 1,
      created: 7,
      open: { deals: 2, valueCents: 10000 },
      winRate: 0.25,
      movesTruncated: false,
      pipelines: [
        {
          pipelineId,
          name: "Inbound",
          stages: [
            {
              stageId: base.id,
              name: base.name,
              kind: "ENTRY",
              deals: 2,
              valueCents: 10_000,
            },
            {
              stageId: done.id,
              name: done.name,
              kind: "EXIT",
              deals: 0,
              valueCents: 0,
            },
          ],
          open: { deals: 2, valueCents: 10_000 },
          created: 7,
          won: { deals: 1, valueCents: 50_000 },
          lost: { deals: 3, valueCents: 26_000 },
          winRate: 0.25,
          lostReasons: [
            { reason: "Preço", deals: 2, valueCents: 25_000 },
            { reason: null, deals: 1, valueCents: 1_000 },
          ],
          moves: [],
          lostReasonsTruncated: false,
        },
      ],
    });
  });

  it("counts each deal once per move of the period, between stages that exist", async () => {
    const { sut, moved, base, done } = await setup();
    const gone = { id: "gone", name: "Antiga" };
    moved("d1", base, done, day(2));
    moved("d1", base, done, day(3));
    moved("d2", { id: base.id, name: "Nome novo" }, done, day(4));
    moved("d3", done, base, day(5));
    moved("d4", base, gone, day(6));
    moved("d5", base, done, day(31));
    moved("d6", base, done, day(7), "b");

    const [pipeline] = (await sut.execute("a", period)).pipelines;

    expect(pipeline?.moves).toEqual([
      {
        fromStageId: base.id,
        fromStageName: "Nome novo",
        toStageId: done.id,
        toStageName: done.name,
        deals: 2,
        forward: true,
      },
      {
        fromStageId: done.id,
        fromStageName: done.name,
        toStageId: base.id,
        toStageName: base.name,
        deals: 1,
        forward: false,
      },
    ]);
  });

  it("has no win rate when nothing closed", async () => {
    const { sut } = await setup();

    const [pipeline] = (await sut.execute("a", period)).pipelines;

    expect(pipeline).toMatchObject({ winRate: null, created: 0 });
  });

  it("reads one pipeline when asked, and only the account's", async () => {
    const { sut, pipelines, groups, pipelineId } = await setup();
    const group = await groups.ensureDefault("a");
    const other = await pipelines.create("a", {
      groupId: group.id,
      name: "Outbound",
    });

    expect((await sut.execute("a", period)).pipelines).toHaveLength(2);
    expect(
      (
        await sut.execute("a", { ...period, pipelineId: other.pipeline.id })
      ).pipelines.map(({ name }) => name),
    ).toEqual(["Outbound"]);
    await expect(
      sut.execute("b", { ...period, pipelineId }),
    ).rejects.toMatchObject({ code: ErrorCodes.PIPELINE_NOT_FOUND });
    expect((await sut.execute("b", period)).pipelines).toEqual([]);
  });

  it("describes a bounded number of pipelines and says there are more", async () => {
    const { sut, pipelines, groups, deals } = await setup();
    const group = await groups.ensureDefault("a");
    for (let i = 0; i < PIPELINE_REPORT_MAX_PIPELINES; i++) {
      await pipelines.create("a", { groupId: group.id, name: `Origem ${i}` });
    }

    const report = await sut.execute("a", period);

    const last = (await pipelines.listSummaries("a")).at(-1)!.pipeline;
    expect(report.pipelines.some((p) => p.pipelineId === last.id)).toBe(false);
    const stage = [...deals.stages!.rows.values()].find(
      (s) => s.pipelineId === last.id && s.kind === "ENTRY",
    )!;
    const won = await deals.create("a", {
      pipelineId: last.id,
      stageId: stage.id,
      contactId: "c1",
      tagIds: [],
      valueCents: 5000,
    });
    await deals.changeStatus(
      "a",
      won!.id,
      { status: "WON", lostReason: null },
      day(2),
    );
    expect(await sut.execute("a", period)).toMatchObject({
      won: { deals: 1, valueCents: 5000 },
      winRate: 1,
    });
    expect(report.pipelineCount).toBe(PIPELINE_REPORT_MAX_PIPELINES + 1);
    expect(report.pipelines).toHaveLength(PIPELINE_REPORT_MAX_PIPELINES);
    expect(report.hasMore).toBe(true);
  });
});
