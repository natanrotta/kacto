import { InMemoryPipelinesRepository } from "../../../test/in-memory-pipelines.repository";
import { InMemoryPipelineStagesRepository } from "../../../test/in-memory-pipeline-stages.repository";
import { availableCapacity } from "@test/work-capacity";
import type { IPipelineAnalytics } from "../../../domain/repository/pipeline-analytics.interface";
import { GetPipelineAnalyticsUseCase } from "./get-pipeline-analytics.use-case";

it("separates cohort conversion from win rate and binds every page to all filters", async () => {
  const total = { created: 8, won: 2, lost: 2, open: 4 };
  const groups = ["one", "two"].map((key) => ({ key, label: key, ...total }));
  const analytics: IPipelineAnalytics = {
    conversion: vi.fn().mockResolvedValue({ total, groups }),
    stageTime: vi.fn(),
  };
  const report = new GetPipelineAnalyticsUseCase(
    availableCapacity,
    analytics,
    new InMemoryPipelinesRepository(new InMemoryPipelineStagesRepository()),
  );
  const q = {
    from: new Date(0),
    to: new Date(1000),
    accountId: "a",
    groupBy: "dealTag" as const,
  };
  const page = await report.conversion({ ...q, limit: 1 });
  expect(page.total).toEqual({ ...total, conversionRate: 0.25, winRate: 0.5 });
  expect(page.groups).toHaveLength(1);
  const cursor = page.nextCursor!;
  await report.conversion({ ...q, limit: 2, cursor });
  expect(analytics.conversion).toHaveBeenLastCalledWith(q, 3, "one");
  for (const patch of [
    { accountId: "b" },
    { groupBy: "contactTag" as const },
    { pipelineId: "other" },
    { to: new Date(2000) },
  ]) {
    await expect(async () =>
      report.conversion({ ...q, ...patch, limit: 1, cursor }),
    ).rejects.toMatchObject({ statusCode: 400 });
  }
  expect(analytics.conversion).toHaveBeenCalledTimes(2);
});

it("distinguishes zero deals from a pipeline outside the account", async () => {
  const pipelines = new InMemoryPipelinesRepository(
    new InMemoryPipelineStagesRepository(),
  );
  const { pipeline } = await pipelines.create("a", {
    groupId: "group",
    name: "Sales",
  });
  const analytics: IPipelineAnalytics = {
    conversion: vi.fn().mockResolvedValue({
      total: { created: 0, won: 0, lost: 0, open: 0 },
      groups: [],
    }),
    stageTime: vi.fn(),
  };
  const report = new GetPipelineAnalyticsUseCase(
    availableCapacity,
    analytics,
    pipelines,
  );
  const query = {
    from: new Date(0),
    to: new Date(1000),
    accountId: "a",
    pipelineId: pipeline.id,
    groupBy: "source" as const,
    limit: 10,
  };
  expect(await report.conversion(query)).toMatchObject({
    total: { created: 0, conversionRate: null, winRate: null },
    groups: [],
  });
  await expect(
    report.conversion({ ...query, accountId: "b" }),
  ).rejects.toMatchObject({ statusCode: 404 });
});
