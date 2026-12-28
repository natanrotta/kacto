import { modelContents } from "@modules/marketplace/test/model-contents.factory";
import { ErrorCodes, ForbiddenError } from "@shared/error";
import { GetMarketplaceModelUseCase } from "./get-marketplace-model.use-case";

const seat = { features: ["TAGS" as const] };

describe("GetMarketplaceModelUseCase", () => {
  let world: ReturnType<typeof modelContents>;
  let get: GetMarketplaceModelUseCase;

  beforeEach(() => {
    world = modelContents();
    get = new GetMarketplaceModelUseCase(world.contents);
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

  it("suggests a free name for a pipeline, and tells which lost reasons are there", async () => {
    const group = await world.groups.ensureDefault("a-1");
    for (const name of ["venda", "Venda 2"])
      await world.pipelines.create("a-1", { groupId: group.id, name });
    const sales = { features: ["PIPELINE" as const] };
    const { model, parts } = await get.execute("a-1", sales, "pipeline-venda");
    const [reason] = model.lostReasons ?? [];
    world.reasons.seed({ accountId: "a-1", label: reason?.toUpperCase() });
    const again = await get.execute("a-1", sales, "pipeline-venda");
    expect(parts[0]).toEqual({
      key: "pipeline",
      type: "pipeline",
      label: "Venda 3",
      stages: [
        { name: "Base", color: "gray" },
        ...(model.stages ?? []),
        { name: "Concluído", color: "green" },
      ],
      isNew: true,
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
    // A read: nothing was created.
    expect(world.pipelines.rows.size).toBe(2);
    expect(world.reasons.rows.size).toBe(1);
  });

  describe("custom fields", () => {
    const sales = { features: ["PIPELINE" as const] };
    const key = "customFields-reuniao";

    it("suggests a free name for a model of them, and says how many more fit", async () => {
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
          label: "Reunião 2",
          description: model.description,
          record: "deal",
          fields: model.fieldTemplates?.[0]?.fields,
          isNew: true,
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
      const all = { features: ["PIPELINE" as const, "TAGS" as const] };
      const free = await get.execute("a-1", all, kit);
      expect(free.parts.some(({ isBlocked }) => isBlocked)).toBe(false);
    });
  });

  it("shows each e-mail of a series with its body, under a free name", async () => {
    const key = "emails-serie-prospeccao-fria";
    const marketing = { features: ["EMAIL_MARKETING" as const] };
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
      `${first?.label} 2`,
      ...parts.slice(1).map(({ label }) => label),
    ]);
    // A read: nothing was created.
    expect(world.emails.rows.size).toBe(2);
  });

  it("refuses a model that does not exist, and a kind the seat cannot create", async () => {
    await expect(get.execute("a-1", seat, "tags-nada")).rejects.toMatchObject({
      statusCode: 404,
      code: ErrorCodes.MARKETPLACE_MODEL_NOT_FOUND,
    });
    await expect(
      get.execute("a-1", { features: ["CONTACTS"] }, "tags-temperatura"),
    ).rejects.toBeInstanceOf(ForbiddenError);
  });
});
