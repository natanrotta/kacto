import {
  AI_ACTION_KINDS,
  MAX_CUSTOM_TEMPLATES_PER_ACCOUNT,
  type MarketplaceApplicationDTO,
  PLATFORM_FEATURES,
  type PlatformFeature,
} from "@pingo/shared-types";
import {
  ApplyMarketplaceModelUseCase,
  GetMarketplaceModelUseCase,
} from "@modules/marketplace/application/use-case/models";
import { InMemoryMarketplaceApplicationsRepository } from "@modules/marketplace/test/in-memory-marketplace-applications.repository";
import { modelContents } from "@modules/marketplace/test/model-contents.factory";
import { crmWorld, dataOf } from "@modules/public-api/test/crm-actions-harness";
import { ErrorCodes } from "@shared/error/error-codes";
import { mockLoggerProvider } from "@test/mocks";
import { MARKETPLACE_ACTIONS } from "@modules/public-api/infrastructure/provider/agent-action-groups";

const instances = vi.hoisted(() => new Map<unknown, unknown>());
vi.mock("tsyringe", async (original) => ({
  ...((await original()) as object),
  container: { resolve: (key: unknown) => instances.get(key) },
}));

const KIT = "kits-time-comercial-b2b";

async function setup(features: readonly PlatformFeature[] = PLATFORM_FEATURES) {
  const world = await crmWorld(instances);
  const contents = modelContents();
  const applications = new InMemoryMarketplaceApplicationsRepository();
  instances
    .set(
      GetMarketplaceModelUseCase,
      new GetMarketplaceModelUseCase(contents.contents, applications),
    )
    .set(
      ApplyMarketplaceModelUseCase,
      new ApplyMarketplaceModelUseCase(
        applications,
        contents.contents,
        mockLoggerProvider(),
      ),
    );
  world.access.features = [...features];
  const ask = async (args: object) =>
    dataOf<{ status: string; actionId: string }>(
      await world.call(MARKETPLACE_ACTIONS, "marketplace_models_apply", args),
    );
  return {
    ...contents,
    world,
    applications,
    ask,
    approve: (actionId: string) =>
      world.approve(MARKETPLACE_ACTIONS, actionId) as Promise<
        Pick<MarketplaceApplicationDTO, "parts"> & { applicationId: string }
      >,
    /** The lines the person reads, by label. */
    shown: () => {
      const [block] = world.lastAction()?.body?.blocks ?? [];
      return block?.type === "fields"
        ? block.items.map(({ label, value }) => [label, value])
        : [];
    },
    account: world.access.accountId,
  };
}

/** Leaves the account with no room for another template of fields. */
function fillTemplates(
  fieldTemplates: ReturnType<typeof modelContents>["fieldTemplates"],
  accountId: string,
) {
  for (let n = 0; n < MAX_CUSTOM_TEMPLATES_PER_ACCOUNT; n += 1)
    fieldTemplates.seed({ accountId, name: `Modelo ${n}` });
}

describe("marketplace_models_apply", () => {
  it("is the tool the catalog names for the marketplace", () => {
    expect(
      AI_ACTION_KINDS.filter(({ group }) => group === "marketplace").flatMap(
        ({ tools }) => [...tools],
      ),
    ).toEqual(MARKETPLACE_ACTIONS.map(({ name }) => name));
  });

  it("creates nothing before a person approves, and shows what it would", async () => {
    const { world, ask, approve, shown, pipelines, account, applications } =
      await setup();
    const before = (await pipelines.listNames(account)).length;
    const { status, actionId } = await ask({ key: "pipeline-venda" });
    expect(status).toBe("pending_approval");
    expect(await pipelines.listNames(account)).toHaveLength(before);
    expect(world.lastAction()).toMatchObject({
      kind: "apply_model",
      status: "pending",
      title: "Aplicar modelo do marketplace",
      summary: "Pipeline · Venda",
    });
    expect(shown()).toEqual([
      ["Pipeline", expect.stringMatching(/^Venda: Base → .+ → Concluído$/)],
      [
        "Campos de negócio",
        expect.stringMatching(/^Qualificação rápida: O que/),
      ],
      ["Campos de negócio", expect.stringMatching(/^Proposta: Valor/)],
      ["Motivos de perda", expect.stringMatching(/^Preço, /)],
      ["Tags", expect.stringMatching(/^Quente, Morno, Frio, /)],
    ]);

    const { applicationId, parts } = await approve(actionId);
    expect(parts[0]).toEqual({
      type: "pipeline",
      id: expect.any(String),
      label: "Venda",
      isNew: true,
    });
    expect(await pipelines.listNames(account)).toHaveLength(before + 1);
    expect(applications.rows).toEqual([
      expect.objectContaining({ userId: null, requestId: actionId }),
    ]);
    expect(applicationId).toBe(applications.rows[0]?.application.toJSON().id);
  });

  it("waits for a person even when the policy was saved as direct", async () => {
    const { world, ask, applications } = await setup();
    world.policy({ apply_model: "direct" });
    expect(await ask({ key: "tags-temperatura" })).toMatchObject({
      status: "pending_approval",
    });
    expect(applications.rows).toHaveLength(0);
  });

  it("applies once, however many times the approved request runs", async () => {
    const { ask, approve, pipelines, account, applications } = await setup();
    const before = (await pipelines.listNames(account)).length;
    const { actionId } = await ask({ key: "pipeline-venda" });
    const first = await approve(actionId);
    expect(await approve(actionId)).toEqual(first);
    expect(applications.rows).toHaveLength(1);
    expect(await pipelines.listNames(account)).toHaveLength(before + 1);
  });

  it("warns who approves about the fields that ask for sensitive data", async () => {
    const { ask, shown } = await setup();
    await ask({ key: "customFields-cadastro-de-paciente" });
    expect(shown()).toEqual([
      ["Campos de contato", expect.stringMatching(/^Cadastro de paciente: /)],
      ["Pede dados sensíveis", "Cadastro de paciente"],
    ]);
  });

  it("answers the first application though nothing is new by then", async () => {
    const { ask, approve, tags, account, fieldTemplates, applications } =
      await setup();
    const pack = await ask({ key: "tags-temperatura" });
    const first = await approve(pack.actionId);
    expect(first.parts.every(({ isNew }) => isNew)).toBe(true);
    expect(await approve(pack.actionId)).toEqual(first);
    expect((await tags.page(account, { limit: 100 })).tags).toHaveLength(
      first.parts.length,
    );

    const fields = await ask({ key: "customFields-qualificacao-rapida" });
    const made = await approve(fields.actionId);
    fillTemplates(fieldTemplates, account);
    expect(await approve(fields.actionId)).toEqual(made);
    expect(applications.rows).toHaveLength(2);
  });

  it("creates a kit without its agents, and says they stay out", async () => {
    const { ask, approve, shown, agents, account } = await setup();
    const { actionId } = await ask({ key: KIT });
    const left = shown().find(([label]) => label === "Fica de fora");
    expect(left?.[1]).toMatch(/SDR de inbound/);
    // The subjects as they are read, not with their variables.
    const emails = shown().filter(([label]) => label === "Template de e-mail");
    expect(emails.length).toBeGreaterThan(1);
    expect(JSON.stringify(emails)).not.toContain("{{");
    const { parts } = await approve(actionId);
    expect(new Set(parts.map(({ type }) => type))).toEqual(
      new Set(["pipeline", "fieldTemplate", "lostReason", "tag", "email"]),
    );
    expect(await agents.list(account)).toEqual([]);
  });

  it("creates only what was shown, though the account could create more", async () => {
    const { world, ask, approve, shown, tags, account } = await setup([
      "PIPELINE",
    ]);
    const { actionId } = await ask({ key: KIT });
    expect(shown().map(([label]) => label)).not.toContain("Tags");
    world.access.features = [...PLATFORM_FEATURES];
    const { parts } = await approve(actionId);
    expect(new Set(parts.map(({ type }) => type))).toEqual(
      new Set(["pipeline", "fieldTemplate", "lostReason"]),
    );
    expect((await tags.page(account, { limit: 100 })).tags).toEqual([]);
  });

  it("reuses what the account has and leaves out what was asked", async () => {
    const { ask, approve, shown, tags, account } = await setup();
    const mine = await tags.create(account, { label: "quente", color: "gray" });
    const { actionId } = await ask({
      key: "tags-temperatura",
      skip: ["tag:morno"],
    });
    expect(shown()).toEqual([
      ["Tags", "Frio"],
      ["Já existe na conta", "quente"],
      ["Fica de fora", "Morno"],
    ]);
    const { parts } = await approve(actionId);
    expect(parts.map(({ label, isNew }) => [label, isNew])).toEqual([
      ["quente", false],
      ["Frio", true],
    ]);
    expect(parts[0]?.id).toBe(mine.id);
  });

  it("says when the fields it reuses are archived", async () => {
    const { ask, shown, fieldTemplates, account: accountId } = await setup();
    fieldTemplates.seed({ accountId, name: "Proposta", isArchived: true });
    fieldTemplates.seed({ accountId, name: "Qualificação rápida" });
    await ask({ key: "pipeline-venda" });
    expect(shown()).toContainEqual([
      "Já existe na conta",
      "Qualificação rápida",
    ]);
    expect(shown()).toContainEqual(["Já existe, mas arquivado", "Proposta"]);
  });

  it("takes a name for one pipeline, one set of fields or one e-mail", async () => {
    const { ask, approve, shown, world } = await setup();
    const { actionId } = await ask({
      key: "pipeline-venda",
      name: "Vendas 2027",
    });
    expect(shown()[0]?.[1]).toMatch(/^Vendas 2027: Base/);
    // What comes with it keeps its own.
    expect(shown()[1]?.[1]).toMatch(/^Qualificação rápida: /);
    expect((await approve(actionId)).parts[0]?.label).toBe("Vendas 2027");

    const before = world.ai.actions.rows.length;
    for (const key of ["tags-temperatura", KIT])
      await expect(ask({ key, name: "Meu" })).rejects.toMatchObject({
        code: ErrorCodes.BAD_REQUEST,
      });
    await expect(
      ask({ key: "pipeline-venda", name: "Meu", skip: ["pipeline:venda"] }),
    ).rejects.toMatchObject({ code: ErrorCodes.BAD_REQUEST });
    // The rule of a pipeline's name, not only the one of the argument.
    await expect(
      ask({ key: "pipeline-venda", name: "x".repeat(200) }),
    ).rejects.toMatchObject({ name: "ZodError" });
    expect(world.ai.actions.rows).toHaveLength(before);
  });

  it("asks nobody for what cannot be done", async () => {
    const { ask, tags, world, account, fieldTemplates } = await setup();
    await expect(ask({ key: "nada" })).rejects.toMatchObject({
      code: ErrorCodes.MARKETPLACE_MODEL_NOT_FOUND,
    });
    await expect(ask({ key: "agents-sdr-de-inbound" })).rejects.toMatchObject({
      statusCode: 403,
    });
    await expect(
      ask({ key: "tags-temperatura", skip: ["tag:outra"] }),
    ).rejects.toMatchObject({ code: ErrorCodes.BAD_REQUEST });
    for (const label of ["Quente", "Morno", "Frio"])
      await tags.create(account, { label, color: "gray" });
    await expect(ask({ key: "tags-temperatura" })).rejects.toMatchObject({
      code: ErrorCodes.MARKETPLACE_NOTHING_TO_APPLY,
    });
    fillTemplates(fieldTemplates, account);
    await expect(ask({ key: KIT })).rejects.toMatchObject({
      code: ErrorCodes.CUSTOM_FIELD_TEMPLATE_LIMIT,
    });
    expect(world.ai.actions.rows).toHaveLength(0);
  });
});
