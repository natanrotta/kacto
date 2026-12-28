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
    expect(parts[1]).toMatchObject({ type: "lostReason", isNew: true });
    expect(again.parts[1]).toEqual({
      key: `reason:${reason?.toLowerCase()}`,
      type: "lostReason",
      label: reason?.toUpperCase(),
      isNew: false,
    });
    // A read: nothing was created.
    expect(world.pipelines.rows.size).toBe(2);
    expect(world.reasons.rows.size).toBe(1);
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
