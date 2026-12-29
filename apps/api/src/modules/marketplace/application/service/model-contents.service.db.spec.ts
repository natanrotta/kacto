import { ListEmailTemplatesUseCase } from "@modules/email-marketing/application/use-case/templates/list-email-templates.use-case";
import { randomUUID } from "node:crypto";
import { prisma } from "@core/database/prisma/prisma-client";
import { CreateAgentUseCase } from "@modules/ai-actions/application/use-case/agents";
import { PrismaAgentsRepository } from "@modules/ai-actions/infrastructure/repository/prisma-agents.repository";
import { PrismaTagsRepository } from "@modules/contacts/infrastructure/repository/prisma-tags.repository";
import { CreateCustomFieldTemplateUseCase } from "@modules/custom-fields/application/use-case/templates";
import { PrismaCustomFieldTemplatesRepository } from "@modules/custom-fields/infrastructure/repository/prisma-custom-field-templates.repository";
import { CreateEmailTemplateUseCase } from "@modules/email-marketing/application/use-case/templates";
import { PrismaEmailTemplatesRepository } from "@modules/email-marketing/infrastructure/repository/prisma-email-templates.repository";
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
import { fakeContentCipher, mockLoggerProvider } from "@test/mocks";
import { AgentPartsService } from "./agent-parts.service";
import { EmailPartsService } from "./email-parts.service";
import { FieldTemplatePartsService } from "./field-template-parts.service";
import { LostReasonPartsService } from "./lost-reason-parts.service";
import { ModelContentsService } from "./model-contents.service";
import { PipelinePartsService } from "./pipeline-parts.service";
import { TagPackService } from "./tag-pack.service";

describe.skipIf(noTestDatabase)("ModelContentsService (Postgres)", () => {
  const applications = new PrismaMarketplaceApplicationsRepository();
  const pipelines = new PrismaPipelinesRepository();
  const reasons = new PrismaLostReasonsRepository();
  const fieldTemplates = new PrismaCustomFieldTemplatesRepository();
  const emails = new PrismaEmailTemplatesRepository();
  const agents = new PrismaAgentsRepository();
  const contents = new ModelContentsService(
    new PipelinePartsService(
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
    new EmailPartsService(emails, new CreateEmailTemplateUseCase(emails)),
    new AgentPartsService(
      agents,
      new CreateAgentUseCase(agents, fakeContentCipher(), mockLoggerProvider()),
    ),
  );
  let accountId: string;
  let userId: string;

  const apply = (model: MarketplaceModel, requestId: string = randomUUID()) =>
    applications.applyOnce(
      { accountId, userId, modelKey: model.key, requestId },
      (previous) =>
        contents.apply(
          { accountId, userId },
          { ...contentsOf(model), previous },
          {},
        ),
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
    emails: await prisma.email_template.count({
      where: { account_id: accountId },
    }),
    agents: await prisma.agent.count({ where: { account_id: accountId } }),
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
    for (const {
      key,
      name,
      pipelines: [{ stages } = { stages: [] }] = [],
    } of models)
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
      (await fieldTemplates.list(accountId, { take: models.length + 1 })).map(
        (each) => [each.name, each.toJSON()],
      ),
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

  it("makes every e-mail of the catalog, with no connection to send", async () => {
    const models = MARKETPLACE_MODELS.filter(({ kind }) => kind === "emails");
    for (const model of models) await apply(model);
    const reader = new ListEmailTemplatesUseCase(emails);
    const made = new Map<string, unknown>();
    let cursor: string | undefined;
    do {
      const page = await reader.execute(accountId, { cursor });
      for (const { name, subject, format, html, text } of page.items) {
        expect(made.has(name)).toBe(false);
        made.set(name, { name, subject, format, html, text });
      }
      cursor = page.meta.nextCursor ?? undefined;
    } while (cursor);
    const wanted = models.flatMap(({ emails: all = [] }) => all);
    expect(made.size).toBe(wanted.length);
    for (const { name, subject, format, html, text } of wanted)
      expect(made.get(name)).toEqual({ name, subject, format, html, text });
  }, 60_000);

  it("leaves no e-mail of a series when one of them fails", async () => {
    const series = MARKETPLACE_MODELS.find(
      ({ key }) => key === "emails-serie-prospeccao-fria",
    )!;
    const requestId = randomUUID();
    const create = emails.create.bind(emails);
    vi.spyOn(emails, "create")
      .mockImplementationOnce(create)
      .mockImplementationOnce(create)
      .mockRejectedValueOnce(new Error("half way"));
    await expect(apply(series, requestId)).rejects.toMatchObject({
      statusCode: 500,
    });
    expect(await count()).toMatchObject({ emails: 0, applications: 0 });
    await apply(series, requestId);
    await applications.uninstall(accountId, series.key);
    const again = await apply(series);
    expect(again.toJSON().parts.every(({ isNew }) => !isNew)).toBe(true);
    expect(await emails.names(accountId)).toHaveLength(4);
  });

  it("matches an e-mail only against the live ones of its own account", async () => {
    const first = MARKETPLACE_MODELS.find(
      ({ key }) => key === "emails-primeiro-contato",
    )!;
    const other = await prisma.account.create({ data: { name: "db spec" } });
    try {
      await contents.apply(
        { accountId: other.id, userId },
        contentsOf(first),
        {},
      );
      expect(await emails.names(accountId)).toEqual([]);
    } finally {
      await prisma.account.delete({ where: { id: other.id } });
    }
    const [part] = (await apply(first)).toJSON().parts;
    await prisma.email_template.update({
      where: { id: part!.id },
      data: { deleted_at: new Date() },
    });
    await applications.uninstall(accountId, first.key);
    await apply(first);
    expect((await emails.names(accountId)).map(({ name }) => name)).toEqual([
      "Primeiro contato",
    ]);
  });

  it("makes every agent of the catalog, with its queue paused", async () => {
    const models = MARKETPLACE_MODELS.filter(({ kind }) => kind === "agents");
    for (const model of models) await apply(model);
    const made = new Map(
      (await agents.list(accountId)).map((agent) => [agent.name, agent]),
    );
    expect(made.size).toBe(models.length);
    for (const { name, agents: [wanted] = [] } of models) {
      const agent = made.get(name)!;
      expect(agent.takesWork, name).toBe(false);
      expect(agent.toJSON(), name).toMatchObject({
        active: true,
        policy: wanted?.policy,
        instructions: wanted?.instructions,
        hears: Object.fromEntries(wanted!.hears.map((type) => [type, true])),
      });
    }
  }, 60_000);

  it("makes every kit, each piece of it, with its agents on its own pipelines", async () => {
    const kits = MARKETPLACE_MODELS.filter(({ kind }) => kind === "kits");
    for (const kit of kits) {
      const { parts } = (await apply(kit)).toJSON();
      const pieces = Object.values(contentsOf(kit)).filter(Array.isArray);
      expect(parts, kit.key).toHaveLength(pieces.flat().length);
      const idOf = new Map(parts.map(({ key, id }) => [key, id]));
      for (const part of parts) {
        if (part.type !== "agent" || !part.follows) continue;
        const agent = await agents.findById(accountId, part.id);
        expect(agent?.reach.pipelineIds, `${kit.key}: ${part.label}`).toEqual(
          part.follows.map((key) => idOf.get(key)),
        );
      }
      // Fifty is the most an account has: each kit in its turn.
      await prisma.agent.deleteMany({ where: { account_id: accountId } });
    }
  }, 120_000);

  it("uninstalls a kit without changing any of the six kinds of data and reuses all their ids", async () => {
    const kit = MARKETPLACE_MODELS.find(
      ({ key }) => key === "kits-time-comercial-b2b",
    )!;
    const original = (await apply(kit)).toJSON().parts;
    expect(new Set(original.map(({ type }) => type)).size).toBe(6);
    const before = await count();
    await applications.uninstall(accountId, kit.key);
    expect(await count()).toEqual(before);
    expect(await applications.lastByModel(accountId)).toEqual([]);
    const reused = (await apply(kit)).toJSON().parts;
    expect(reused.map(({ id }) => id)).toEqual(original.map(({ id }) => id));
    expect(reused.every((part) => !part.isNew)).toBe(true);
    expect(await count()).toEqual({ ...before, applications: 2 });
  });

  it("leaves nothing of a kit when its last agent fails", async () => {
    const kit = MARKETPLACE_MODELS.find(
      ({ key }) => key === "kits-time-comercial-b2b",
    )!;
    const requestId = randomUUID();
    const create = agents.create.bind(agents);
    vi.spyOn(agents, "create")
      .mockImplementationOnce(create)
      .mockImplementationOnce(create)
      .mockRejectedValueOnce(new Error("half way"));
    await expect(apply(kit, requestId)).rejects.toMatchObject({
      statusCode: 500,
    });
    const nothing = Object.fromEntries(
      Object.keys(await count()).map((each) => [each, 0]),
    );
    expect(await count()).toEqual(nothing);
    await apply(kit, requestId);
    expect(await count()).toMatchObject({ agents: 3, applications: 1 });
  });

  it("reuses one agent and stops at the limit for a different agent", async () => {
    const reception = MARKETPLACE_MODELS.find(
      ({ key }) => key === "agents-recepcao",
    )!;
    const original = await apply(reception);
    await applications.uninstall(accountId, reception.key);
    const again = await apply(reception);
    expect(again.toJSON().parts[0]).toMatchObject({
      id: original.toJSON().parts[0]?.id,
      isNew: false,
    });
    expect(await agents.list(accountId)).toHaveLength(1);
    await prisma.agent.createMany({
      data: Array.from({ length: 49 }, (_, index) => ({
        account_id: accountId,
        key: `outro-${index}`,
        name: `Outro ${index}`,
        color: 0,
        source: "DASHBOARD",
        policy: {},
      })),
    });
    const another = MARKETPLACE_MODELS.find(
      ({ kind, key }) => kind === "agents" && key !== reception.key,
    )!;
    await expect(apply(another)).rejects.toMatchObject({
      code: "AGENT_LIMIT_REACHED",
    });
    expect(await count()).toMatchObject({ agents: 50, applications: 2 });
  });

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
      emails: 0,
      agents: 0,
      applications: 0,
    });
    await apply(sale, requestId);
    expect(await count()).toMatchObject({ pipelines: 1, applications: 1 });
  });

  it("allows only one installation when two people apply the same model concurrently", async () => {
    const done = await Promise.allSettled([apply(sale), apply(sale)]);
    const applied = done.filter(({ status }) => status === "fulfilled").length;
    expect(applied).toBe(1);
    expect(await count()).toMatchObject({
      groups: 1,
      pipelines: applied,
      reasons: sale.lostReasons?.length,
      applications: applied,
    });
  });
});
