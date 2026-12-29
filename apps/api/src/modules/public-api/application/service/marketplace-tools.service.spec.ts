import type { PlatformFeature } from "@pingo/shared-types";
import {
  GetMarketplaceModelUseCase,
  ListMarketplaceModelsUseCase,
} from "@modules/marketplace/application/use-case/models";
import { InMemoryMarketplaceApplicationsRepository } from "@modules/marketplace/test/in-memory-marketplace-applications.repository";
import { modelContents } from "@modules/marketplace/test/model-contents.factory";
import { crmWorld, dataOf } from "@modules/public-api/test/crm-actions-harness";
import { ErrorCodes } from "@shared/error/error-codes";
import { MARKETPLACE_TOOLS } from "@modules/public-api/infrastructure/provider/mcp-tool-groups";

const instances = vi.hoisted(() => new Map<unknown, unknown>());
vi.mock("tsyringe", async (original) => ({
  ...((await original()) as object),
  container: { resolve: (key: unknown) => instances.get(key) },
}));

interface Page {
  total: number;
  models: { key: string; kind: string; area: string; appliedAt: string }[];
  nextCursor: string | null;
}

interface Detail {
  model: { key: string; kind: string };
  parts: Record<string, unknown>[];
  fieldRoom?: number;
}

async function setup(...features: PlatformFeature[]) {
  const world = await crmWorld(instances);
  const contents = modelContents();
  const applications = new InMemoryMarketplaceApplicationsRepository();
  instances
    .set(
      ListMarketplaceModelsUseCase,
      new ListMarketplaceModelsUseCase(applications),
    )
    .set(
      GetMarketplaceModelUseCase,
      new GetMarketplaceModelUseCase(contents.contents, applications),
    );
  world.access.features = features;
  const call = async <T>(name: string, args: unknown) =>
    dataOf<T>(await world.call(MARKETPLACE_TOOLS, name, args));
  return {
    ...contents,
    applications,
    account: world.access.accountId,
    list: (args: object = {}) => call<Page>("marketplace_models_list", args),
    get: (key: string) => call<Detail>("marketplace_models_get", { key }),
  };
}

describe("marketplace_models_list", () => {
  it("pages through every model of the kinds the connection may apply", async () => {
    const { list } = await setup("PIPELINE", "TAGS");
    const keys: string[] = [];
    const kinds = new Set<string>();
    let cursor: string | null = null;
    let total = 0;
    do {
      const page: Page = await list({ limit: 100, ...(cursor && { cursor }) });
      page.models.forEach(({ key, kind }) => {
        keys.push(key);
        kinds.add(kind);
      });
      ({ nextCursor: cursor, total } = page);
    } while (cursor);

    expect(new Set(keys).size).toBe(total);
    expect(keys).toHaveLength(total);
    // An e-mail asks for its module, and an agent for an ADMIN.
    expect([...kinds].sort()).toEqual([
      "customFields",
      "kits",
      "lostReasons",
      "pipeline",
      "tags",
    ]);
  });

  it("filters by kind, area and every word, whatever the accents", async () => {
    const { list } = await setup("PIPELINE", "TAGS");
    const { models, nextCursor } = await list({
      kind: "tags",
      search: "TEMPERATURA",
    });
    expect(models.map(({ key }) => key)).toContain("tags-temperatura");
    expect(nextCursor).toBeNull();
    const service = await list({ area: "service", limit: 100 });
    expect(service.total).toBeGreaterThan(0);
    expect(new Set(service.models.map(({ area }) => area))).toEqual(
      new Set(["service"]),
    );
    const accented = await list({ search: "prospecção" });
    expect(accented.total).toBeGreaterThan(0);
    expect(await list({ search: "prospeccao" })).toEqual(accented);
    expect(await list({ search: "temperatura xyz" })).toMatchObject({
      total: 0,
      models: [],
    });
  });

  it("tells which ones the account already applied", async () => {
    const { list, applications, account } = await setup("TAGS");
    await applications.applyOnce(
      {
        accountId: account,
        userId: null,
        modelKey: "tags-temperatura",
        requestId: "r-1",
      },
      async () => [],
    );
    const { models } = await list({ search: "temperatura" });
    const at = (key: string) => models.find((one) => one.key === key);
    expect(at("tags-temperatura")?.appliedAt).toEqual(expect.any(String));
  });

  it("refuses a cursor that is not of the list, and offers nothing without a module", async () => {
    const { list } = await setup("TAGS");
    await expect(
      list({ kind: "tags", cursor: "pipeline-venda" }),
    ).rejects.toMatchObject({ code: ErrorCodes.BAD_REQUEST });
    const { list: none } = await setup("MCP");
    expect(await none()).toEqual({ total: 0, models: [], nextCursor: null });
  });
});

describe("marketplace_models_get", () => {
  it("says what would be created now, under which name and with what inside", async () => {
    const { get, pipelines, groups, account } = await setup("PIPELINE");
    const before = await get("pipeline-venda");
    expect(before.model).toMatchObject({ kind: "pipeline", name: "Venda" });
    expect(before.parts[0]).toEqual({
      key: "pipeline:venda",
      type: "pipeline",
      label: "Venda",
      isNew: true,
      stages: expect.arrayContaining(["Base", "Concluído"]),
    });
    expect(before.parts[1]).toEqual({
      key: "fields:qualificação rápida",
      type: "fieldTemplate",
      label: "Qualificação rápida",
      isNew: true,
      record: "deal",
      fields: expect.arrayContaining(["Orçamento"]),
    });
    const group = await groups.ensureDefault(account);
    await pipelines.create(account, { groupId: group.id, name: "Venda" });
    expect((await get("pipeline-venda")).parts[0]).toMatchObject({
      label: "Venda",
      isNew: false,
    });
  });

  it("marks what the connection cannot create, the agents always", async () => {
    const { get } = await setup("PIPELINE");
    const { parts, fieldRoom } = await get("kits-time-comercial-b2b");
    const blocked = new Set(
      parts.filter((part) => part["isBlocked"]).map((part) => part["type"]),
    );
    expect(blocked).toEqual(new Set(["tag", "email", "agent"]));
    expect(fieldRoom).toBeGreaterThan(0);
    // How an agent works is for who may create it.
    expect(JSON.stringify(parts)).not.toMatch(/"(instructions|policy|setup)"/);
  });

  it("shows the words of an e-mail, never its markup", async () => {
    const { get, list } = await setup("EMAIL_MARKETING");
    const { models } = await list({ kind: "emails", limit: 100 });
    const details = await Promise.all(models.map(({ key }) => get(key)));
    const emails = details.flatMap(({ parts }) => parts);
    expect(new Set(emails.map(({ format }) => format)).size).toBe(2);
    for (const { subject, excerpt } of emails) {
      expect(subject).toEqual(expect.any(String));
      expect(excerpt).toMatch(/\S/);
      expect(excerpt).not.toMatch(/<\/?[a-z]/i);
    }
  });

  it("refuses a model that does not exist or is not for the connection", async () => {
    const { get } = await setup("PIPELINE", "AI_ACTIONS");
    await expect(get("nada")).rejects.toMatchObject({
      code: ErrorCodes.MARKETPLACE_MODEL_NOT_FOUND,
    });
    await expect(get("tags-temperatura")).rejects.toMatchObject({
      statusCode: 403,
    });
    await expect(get("agents-sdr-de-inbound")).rejects.toMatchObject({
      statusCode: 403,
    });
  });
});
