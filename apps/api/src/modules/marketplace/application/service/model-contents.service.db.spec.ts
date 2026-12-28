import { randomUUID } from "node:crypto";
import { prisma } from "@core/database/prisma/prisma-client";
import { PrismaTagsRepository } from "@modules/contacts/infrastructure/repository/prisma-tags.repository";
import { CreateCustomFieldTemplateUseCase } from "@modules/custom-fields/application/use-case/templates";
import { PrismaCustomFieldTemplatesRepository } from "@modules/custom-fields/infrastructure/repository/prisma-custom-field-templates.repository";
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
import { FieldTemplatePartsService } from "./field-template-parts.service";
import { LostReasonPartsService } from "./lost-reason-parts.service";
import { ModelContentsService } from "./model-contents.service";
import { PipelinePartService } from "./pipeline-part.service";
import { TagPackService } from "./tag-pack.service";

describe.skipIf(noTestDatabase)("ModelContentsService (Postgres)", () => {
  const applications = new PrismaMarketplaceApplicationsRepository();
  const pipelines = new PrismaPipelinesRepository();
  const reasons = new PrismaLostReasonsRepository();
  const fieldTemplates = new PrismaCustomFieldTemplatesRepository();
  const contents = new ModelContentsService(
    new PipelinePartService(
      pipelines,
      new CreatePipelineUseCase(
        new PrismaPipelineGroupsRepository(),
        pipelines,
      ),
    ),
    new FieldTemplatePartsService(
      fieldTemplates,
      new CreateCustomFieldTemplateUseCase(fieldTemplates),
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
    fieldTemplates: await prisma.custom_field_template.count({
      where: { account_id: accountId },
    }),
    tags: await prisma.tag.count({ where: { account_id: accountId } }),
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
    // The kits share models of custom fields: one of each, not one per kit.
    const inside = new Set(
      models.flatMap(({ fieldTemplates: all = [] }) =>
        all.map((template) => template.name),
      ),
    );
    expect(await count()).toMatchObject({
      groups: 1,
      fieldTemplates: inside.size,
    });
  }, 60_000);

  it("makes every model of custom fields with its fields and options in order", async () => {
    const models = MARKETPLACE_MODELS.filter(
      ({ kind }) => kind === "customFields",
    );
    for (const model of models) await apply(model);
    const made = new Map(
      (await fieldTemplates.list(accountId)).map((each) => [
        each.name,
        each.toJSON(),
      ]),
    );
    expect(made.size).toBe(models.length);
    for (const { name, fieldTemplates: [wanted] = [] } of models)
      expect(
        made.get(name)?.fields.map(({ label, type, options }) => ({
          label,
          type,
          ...(options.length > 0 && {
            options: options.map((option) => option.label),
          }),
        })),
        name,
      ).toEqual(wanted?.fields);
  }, 60_000);

  it("leaves nothing of the kit when the custom fields do not fit", async () => {
    await prisma.custom_field_template.createMany({
      data: Array.from({ length: 99 }, (_, index) => ({
        account_id: accountId,
        name: `Modelo ${index}`,
      })),
    });
    const kit = MARKETPLACE_MODELS.find(
      ({ key }) => key === "pipeline-inside-sales",
    )!;
    await expect(apply(kit)).rejects.toMatchObject({
      code: "CUSTOM_FIELD_TEMPLATE_LIMIT",
    });
    expect(await count()).toMatchObject({
      pipelines: 0,
      fieldTemplates: 99,
      tags: 0,
      applications: 0,
    });
  });

  it("shares the custom fields of two kits applied at the same time", async () => {
    const kits = MARKETPLACE_MODELS.filter(({ key }) =>
      ["pipeline-inside-sales", "pipeline-outbound"].includes(key),
    );
    const names = new Set(
      kits.flatMap(({ fieldTemplates: all = [] }) =>
        all.map(({ name }) => name),
      ),
    );
    await Promise.all(kits.map((kit) => apply(kit)));
    expect(await count()).toMatchObject({
      pipelines: 2,
      fieldTemplates: names.size,
      applications: 2,
    });
  });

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
      fieldTemplates: 0,
      tags: 0,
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
