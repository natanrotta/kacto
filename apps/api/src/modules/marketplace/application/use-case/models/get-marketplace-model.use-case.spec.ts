import {
  AI_ACTION_KIND_KEYS,
  MAX_AGENTS_PER_ACCOUNT,
} from "@pingo/shared-types";
import { modelContents } from "@modules/marketplace/test/model-contents.factory";
import { InMemoryMarketplaceApplicationsRepository } from "@modules/marketplace/test/in-memory-marketplace-applications.repository";
import { seatOf } from "@modules/marketplace/test/seat";
import { ErrorCodes, ForbiddenError } from "@shared/error";
import { GetMarketplaceModelUseCase } from "./get-marketplace-model.use-case";

const seat = seatOf(["TAGS"]);

describe("GetMarketplaceModelUseCase", () => {
  let world: ReturnType<typeof modelContents>;
  let get: GetMarketplaceModelUseCase;
  let applications: InMemoryMarketplaceApplicationsRepository;

  beforeEach(() => {
    world = modelContents();
    applications = new InMemoryMarketplaceApplicationsRepository();
    get = new GetMarketplaceModelUseCase(world.contents, applications);
  });

  it("returns only the latest selection for this account and the modules the seat can still use", async () => {
    const key = "pipeline-venda";
    const sales = seatOf(["PIPELINE"]);
    const install = (accountId: string, requestId: string) =>
      applications.applyOnce(
        { accountId, requestId, modelKey: key, userId: null },
        async () => [
          {
            type: "pipeline",
            id: requestId,
            key: "pipeline:venda",
            label: "Venda SP",
            stages: [],
            isNew: true,
          },
          {
            type: "tag",
            id: "private",
            key: "tag:frio",
            label: "Frio",
            color: "blue",
            isNew: false,
          },
        ],
      );
    await install("a-1", "first");
    await applications.uninstall("a-1", key);
    await install("a-1", "latest");
    await install("a-2", "other");
    expect(
      (await get.execute("a-1", sales, key)).lastInstallation,
    ).toBeUndefined();
    const detail = await get.execute("a-1", sales, key, {
      includeInstallation: true,
    });
    expect(detail.lastInstallation?.items).toEqual([
      { id: "latest", type: "pipeline", label: "Venda SP", isNew: true },
    ]);
  });

  it("tells what the account already has, as it is there", async () => {
    const { tags } = world;
    await tags.create("a-1", { label: "quente", color: "gray" });
    await tags.create("a-2", { label: "Frio", color: "lime" });
    const { model, parts } = await get.execute("a-1", seat, "tags-temperatura");
    expect(model).toMatchObject({ name: "Temperatura" });
    expect(parts).toEqual([
      {
        key: "tag:quente",
        type: "tag",
        label: "quente",
        color: "gray",
        isNew: false,
      },
      {
        key: "tag:morno",
        type: "tag",
        label: "Morno",
        color: "pink",
        isNew: true,
      },
      {
        key: "tag:frio",
        type: "tag",
        label: "Frio",
        color: "blue",
        isNew: true,
      },
    ]);
    // A read: nothing was created.
    expect(tags.rows.size).toBe(2);
  });

  it("reuses the existing pipeline, and tells which lost reasons are there", async () => {
    const group = await world.groups.ensureDefault("a-1");
    for (const name of ["venda", "Venda 2"])
      await world.pipelines.create("a-1", { groupId: group.id, name });
    const sales = seatOf(["PIPELINE"]);
    const { model, parts } = await get.execute("a-1", sales, "pipeline-venda");
    const [reason] = model.lostReasons ?? [];
    world.reasons.seed({ accountId: "a-1", label: reason?.toUpperCase() });
    const again = await get.execute("a-1", sales, "pipeline-venda");
    expect(parts[0]).toEqual({
      key: "pipeline:venda",
      type: "pipeline",
      label: "venda",
      stages: [
        { name: "Base", color: "gray" },
        ...(model.pipelines?.[0]?.stages ?? []),
        { name: "Concluído", color: "green" },
      ],
      isNew: false,
    });
    const reasonOf = (all: typeof parts) =>
      all.find(({ type }) => type === "lostReason");
    expect(reasonOf(parts)).toMatchObject({ isNew: true });
    expect(reasonOf(again.parts)).toEqual({
      key: `reason:${reason?.toLowerCase()}`,
      type: "lostReason",
      label: reason?.toUpperCase(),
      isNew: false,
    });
    expect(again.parts[0]?.isNew).toBe(false);
    // A read: nothing was created.
    expect(world.pipelines.rows.size).toBe(2);
    expect(world.reasons.rows.size).toBe(1);
  });

  describe("custom fields", () => {
    const sales = seatOf(["PIPELINE"]);
    const key = "customFields-reuniao";

    it("reuses a matching template, and says how many more fit", async () => {
      const { fieldTemplates } = world;
      fieldTemplates.seed({ accountId: "a-1", name: "reunião" });
      for (let n = 0; n < 4; n += 1)
        fieldTemplates.seed({
          accountId: "a-1",
          name: `Do contato ${n}`,
          appliesToContacts: true,
        });
      fieldTemplates.seed({
        accountId: "a-1",
        name: "Fora de uso",
        appliesToDeals: true,
        isArchived: true,
      });
      fieldTemplates.seed({ accountId: "a-2", name: "Reunião 2" });
      const { model, parts, fieldRoom } = await get.execute("a-1", sales, key);
      expect(parts).toEqual([
        {
          key: "fields:reunião",
          type: "fieldTemplate",
          label: "reunião",
          description: model.description,
          record: "deal",
          fields: model.fieldTemplates?.[0]?.fields,
          isNew: false,
        },
      ]);
      expect(fieldRoom).toEqual({ account: 95, contact: 1, deal: 5 });
    });

    it("reuses in a kit the one the account has under the same name", async () => {
      world.fieldTemplates.seed({ accountId: "a-1", name: "REUNIÃO" });
      const { parts } = await get.execute(
        "a-1",
        sales,
        "pipeline-inside-sales",
      );
      const inside = parts.filter(({ type }) => type === "fieldTemplate");
      expect(inside.map(({ label, isNew }) => [label, isNew])).toContainEqual([
        "REUNIÃO",
        false,
      ]);
      expect(inside.length).toBeGreaterThan(1);
    });

    it("says when the one it reuses is archived, and leaves it so", async () => {
      const { id } = world.fieldTemplates.seed({
        accountId: "a-1",
        name: "Reunião",
        isArchived: true,
      });
      const { parts } = await get.execute(
        "a-1",
        sales,
        "pipeline-inside-sales",
      );
      const inside = parts.filter((part) => part.type === "fieldTemplate");
      expect(inside.filter(({ isArchived }) => isArchived)).toEqual([
        expect.objectContaining({ label: "Reunião", isNew: false }),
      ]);
      expect(world.fieldTemplates.rows.get(id)?.template.isArchived).toBe(true);
    });

    it("marks what the seat cannot create, and only that", async () => {
      const kit = "pipeline-inside-sales";
      const { parts } = await get.execute("a-1", sales, kit);
      const blocked = parts.filter(({ isBlocked }) => isBlocked);
      expect(blocked.length).toBeGreaterThan(0);
      expect(new Set(blocked.map(({ type }) => type))).toEqual(
        new Set(["tag"]),
      );
      const [tag] = blocked;
      // Whether the account has it is not for this seat to know.
      await world.tags.create("a-1", {
        label: tag?.label.toUpperCase() ?? "",
        color: "gray",
      });
      const again = await get.execute("a-1", sales, kit);
      expect(again.parts.find(({ key }) => key === tag?.key)).toEqual(tag);
      const all = seatOf(["PIPELINE", "TAGS"]);
      const free = await get.execute("a-1", all, kit);
      expect(free.parts.some(({ isBlocked }) => isBlocked)).toBe(false);
    });
  });

  it("shows each e-mail of a series and marks existing templates", async () => {
    const key = "emails-serie-prospeccao-fria";
    const marketing = seatOf(["EMAIL_MARKETING"]);
    const { model, parts } = await get.execute("a-1", marketing, key);
    const [first] = parts;
    expect(parts).toHaveLength(4);
    expect(first).toEqual({
      key: "email:prospecção fria · 1. primeiro contato",
      type: "email",
      label: "Prospecção fria · 1. Primeiro contato",
      subject: expect.any(String),
      format: "TEXT",
      day: 0,
      body: { format: "TEXT", html: null, text: expect.any(String) },
      isNew: true,
    });
    expect(model.emails?.[0]).toEqual({
      name: first?.label,
      subject: expect.any(String),
      format: "TEXT",
      day: 0,
    });
    const taken = first?.label.toUpperCase();
    world.emails.seed({ accountId: "a-1", name: taken });
    world.emails.seed({ accountId: "a-2", name: `${taken} 2` });
    const again = await get.execute("a-1", marketing, key);
    expect(again.parts.map(({ label }) => label)).toEqual([
      taken,
      ...parts.slice(1).map(({ label }) => label),
    ]);
    expect(again.parts[0]?.isNew).toBe(false);
    // A read: nothing was created.
    expect(world.emails.rows.size).toBe(2);
  });

  describe("an agent", () => {
    const admin = seatOf(["AI_ACTIONS"], "ADMIN");
    const key = "agents-recepcao";

    it("recognizes an agent with the same name", async () => {
      world.agents.seed({ accountId: "a-1", name: "RECEPÇÃO" });
      world.agents.seed({ accountId: "a-2", name: "Recepção 2" });
      const { model, parts, agentRoom } = await get.execute("a-1", admin, key);
      expect(parts).toEqual([
        {
          ...model.agents?.[0],
          name: undefined,
          key: "agent:recepção",
          type: "agent",
          label: "RECEPÇÃO",
          setup: {
            policy: expect.objectContaining({
              send_message: "direct",
              delete_contacts: "blocked",
            }),
            instructions: expect.stringContaining("Como trabalhar"),
          },
          isNew: false,
        },
      ]);
      const [part] = parts;
      const { policy } = (part?.type === "agent" && part.setup) || {};
      expect(Object.keys(policy ?? {}).sort()).toEqual(
        [...AI_ACTION_KIND_KEYS].sort(),
      );
      expect(agentRoom).toBe(MAX_AGENTS_PER_ACCOUNT - 1);
    });

    it("says when there is no room for one more", async () => {
      for (let n = 0; n < MAX_AGENTS_PER_ACCOUNT; n += 1)
        world.agents.seed({ accountId: "a-1", name: `Agente ${n}` });
      expect(await get.execute("a-1", admin, key)).toMatchObject({
        agentRoom: 0,
      });
    });

    it("is refused to who is not an ADMIN", async () => {
      await expect(
        get.execute("a-1", seatOf(["AI_ACTIONS"]), key),
      ).rejects.toBeInstanceOf(ForbiddenError);
    });
  });

  it("shows a kit whole, with what the seat cannot create marked", async () => {
    const key = "kits-time-comercial-b2b";
    const { model, parts, agentRoom } = await get.execute(
      "a-1",
      seatOf(["PIPELINE", "TAGS"]),
      key,
    );
    const labels = (type: string) =>
      parts.filter((part) => part.type === type).map(({ label }) => label);
    expect(labels("pipeline")).toEqual(
      model.pipelines?.map(({ name }) => name),
    );
    expect(labels("pipeline").length).toBeGreaterThan(1);
    expect(
      new Set(parts.filter((part) => part.isBlocked).map(({ type }) => type)),
    ).toEqual(new Set(["email", "agent"]));
    expect(agentRoom).toBeUndefined();
    expect(JSON.stringify(parts)).not.toContain('"setup"');
  });

  it("refuses a model that does not exist, and a kind the seat cannot create", async () => {
    await expect(get.execute("a-1", seat, "tags-nada")).rejects.toMatchObject({
      statusCode: 404,
      code: ErrorCodes.MARKETPLACE_MODEL_NOT_FOUND,
    });
    await expect(
      get.execute("a-1", seatOf(["CONTACTS"]), "tags-temperatura"),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
