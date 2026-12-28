import { randomUUID } from "node:crypto";
import { prisma } from "@core/database/prisma/prisma-client";
import { PrismaTagsRepository } from "@modules/contacts/infrastructure/repository/prisma-tags.repository";
import { MARKETPLACE_MODELS } from "@modules/marketplace/constant/catalog";
import {
  contentsOf,
  type MarketplaceModel,
} from "@modules/marketplace/domain/value-object/marketplace-model";
import { PrismaMarketplaceApplicationsRepository } from "@modules/marketplace/infrastructure/repository/prisma-marketplace-applications.repository";
import { CreatePipelineUseCase } from "@modules/pipeline/application/use-case/pipelines";
import { PrismaLostReasonsRepository } from "@modules/pipeline/infrastructure/repository/prisma-lost-reasons.repository";
import { PrismaPipelineGroupsRepository } from "@modules/pipeline/infrastructure/repository/prisma-pipeline-groups.repository";
import { PrismaPipelinesRepository } from "@modules/pipeline/infrastructure/repository/prisma-pipelines.repository";
import { noTestDatabase } from "@test/database";
import { LostReasonPartsService } from "./lost-reason-parts.service";
import { ModelContentsService } from "./model-contents.service";
import { PipelinePartService } from "./pipeline-part.service";
import { TagPackService } from "./tag-pack.service";

describe.skipIf(noTestDatabase)("ModelContentsService (Postgres)", () => {
  const applications = new PrismaMarketplaceApplicationsRepository();
  const pipelines = new PrismaPipelinesRepository();
  const reasons = new PrismaLostReasonsRepository();
  const contents = new ModelContentsService(
    new PipelinePartService(
      pipelines,
      new CreatePipelineUseCase(
        new PrismaPipelineGroupsRepository(),
        pipelines,
      ),
    ),
    new LostReasonPartsService(reasons),
    new TagPackService(new PrismaTagsRepository()),
  );
  let accountId: string;
  let userId: string;

  const apply = (model: MarketplaceModel, requestId: string = randomUUID()) =>
    applications.applyOnce(
      { accountId, userId, modelKey: model.key, requestId },
      () => contents.apply(accountId, contentsOf(model), {}),
    );
  const count = async () => ({
    groups: await prisma.pipeline_group.count({
      where: { account_id: accountId },
    }),
    pipelines: await prisma.pipeline.count({
      where: { account_id: accountId },
    }),
    stages: await prisma.pipeline_stage.count({
      where: { account_id: accountId },
    }),
    reasons: await prisma.deal_lost_reason.count({
      where: { account_id: accountId },
    }),
    applications: await prisma.marketplace_application.count({
      where: { account_id: accountId },
    }),
  });
  const sale = MARKETPLACE_MODELS.find(({ key }) => key === "pipeline-venda")!;

  beforeEach(async () => {
    accountId = (await prisma.account.create({ data: { name: "db spec" } })).id;
    userId = (
      await prisma.user.create({
        data: {
          account_id: accountId,
          name: "Ana",
          email: `${randomUUID()}@example.com`,
        },
      })
    ).id;
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await prisma.user.deleteMany({ where: { id: userId } });
    await prisma.account.deleteMany({ where: { id: accountId } });
  });

  it("makes every pipeline of the catalog with its stages in order", async () => {
    const models = MARKETPLACE_MODELS.filter(({ kind }) => kind === "pipeline");
    for (const model of models) await apply(model);
    const rows = await prisma.pipeline.findMany({
      where: { account_id: accountId },
      include: { stages: { orderBy: { position: "asc" } } },
    });
    const made = new Map(rows.map((row) => [row.name, row.stages]));
    for (const { key, name, stages = [] } of models)
      expect(
        made.get(name)?.map((stage) => [stage.name, stage.kind]),
        key,
      ).toEqual([
        ["Base", "ENTRY"],
        ...stages.map((stage) => [stage.name, "CUSTOM"]),
        ["Concluído", "EXIT"],
      ]);
    expect(rows).toHaveLength(models.length);
    expect((await count()).groups).toBe(1);
  }, 60_000);

  it("leaves no pipeline, group or application when the lost reasons fail", async () => {
    const requestId = randomUUID();
    vi.spyOn(reasons, "findOrCreateByLabels").mockRejectedValueOnce(
      new Error("half way"),
    );
    await expect(apply(sale, requestId)).rejects.toMatchObject({
      statusCode: 500,
    });
    expect(await count()).toEqual({
      groups: 0,
      pipelines: 0,
      stages: 0,
      reasons: 0,
      applications: 0,
    });
    await apply(sale, requestId);
    expect(await count()).toMatchObject({ pipelines: 1, applications: 1 });
  });

  it("numbers the name when two people apply it at the same time, or refuses one whole", async () => {
    const done = await Promise.allSettled([apply(sale), apply(sale)]);
    const applied = done.filter(({ status }) => status === "fulfilled").length;
    expect(applied).toBeGreaterThan(0);
    expect(await count()).toMatchObject({
      groups: 1,
      pipelines: applied,
      reasons: sale.lostReasons?.length,
      applications: applied,
    });
  });
});
