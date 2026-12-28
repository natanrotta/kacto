import { InMemoryTagsRepository } from "@modules/contacts/test/in-memory-tags.repository";
import { TagPackService } from "@modules/marketplace/application/service/tag-pack.service";
import { ErrorCodes, ForbiddenError } from "@shared/error";
import { GetMarketplaceModelUseCase } from "./get-marketplace-model.use-case";

const seat = { features: ["TAGS" as const] };

describe("GetMarketplaceModelUseCase", () => {
  let tags: InMemoryTagsRepository;
  let get: GetMarketplaceModelUseCase;

  beforeEach(() => {
    tags = new InMemoryTagsRepository();
    get = new GetMarketplaceModelUseCase(new TagPackService(tags));
  });

  it("tells what the account already has, as it is there", async () => {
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
