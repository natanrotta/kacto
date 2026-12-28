import { InMemoryTagsRepository } from "@modules/contacts/test/in-memory-tags.repository";
import { TagPackService } from "@modules/marketplace/application/service/tag-pack.service";
import { InMemoryMarketplaceApplicationsRepository } from "@modules/marketplace/test/in-memory-marketplace-applications.repository";
import { ErrorCodes, ForbiddenError } from "@shared/error";
import { mockLoggerProvider } from "@test/mocks";
import { ApplyMarketplaceModelUseCase } from "./apply-marketplace-model.use-case";

describe("ApplyMarketplaceModelUseCase", () => {
  let tags: InMemoryTagsRepository;
  let applications: InMemoryMarketplaceApplicationsRepository;
  let apply: ApplyMarketplaceModelUseCase;
  const input = {
    accountId: "a-1",
    userId: "u-1",
    seat: { features: ["TAGS" as const] },
    key: "tags-temperatura",
    requestId: "r-1",
  };
  const stored = () =>
    [...tags.rows.values()].map(({ label, color }) => [label, color]);

  beforeEach(() => {
    tags = new InMemoryTagsRepository();
    applications = new InMemoryMarketplaceApplicationsRepository();
    apply = new ApplyMarketplaceModelUseCase(
      applications,
      new TagPackService(tags),
      mockLoggerProvider(),
    );
  });

  it("creates the tags with the colors of the model", async () => {
    const { modelKey, parts } = await apply.execute(input);
    expect(modelKey).toBe("tags-temperatura");
    expect(stored()).toEqual([
      ["Quente", "red"],
      ["Morno", "pink"],
      ["Frio", "blue"],
    ]);
    expect(parts).toEqual(
      [...tags.rows.values()].map(({ id, label, color }) => ({
        key: `tag:${label.toLowerCase()}`,
        type: "tag",
        id,
        label,
        color,
        isNew: true,
      })),
    );
  });

  it("reuses a tag the account has, whatever its case, and keeps its color", async () => {
    const mine = await tags.create("a-1", { label: "quente", color: "gray" });
    const { parts } = await apply.execute(input);
    expect(parts.map(({ isNew }) => isNew)).toEqual([false, true, true]);
    expect(parts[0]).toMatchObject({
      id: mine.id,
      label: "quente",
      color: "gray",
    });
    expect(stored()).toHaveLength(3);
  });

  it("leaves out the skipped pieces, and refuses to leave out all of them", async () => {
    await apply.execute({ ...input, skip: ["tag:morno"] });
    expect(stored().map(([label]) => label)).toEqual(["Quente", "Frio"]);
    await expect(
      apply.execute({
        ...input,
        requestId: "r-2",
        skip: ["tag:quente", "tag:morno", "tag:frio"],
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: ErrorCodes.MARKETPLACE_NOTHING_TO_APPLY,
    });
    expect(applications.rows).toHaveLength(1);
  });

  it("answers the first application when the request comes again", async () => {
    const first = await apply.execute(input);
    expect(await apply.execute(input)).toEqual(first);
    expect(applications.rows).toHaveLength(1);
  });

  it("refuses a model that does not exist, and a kind the seat cannot create", async () => {
    await expect(
      apply.execute({ ...input, key: "tags-nada" }),
    ).rejects.toMatchObject({ code: ErrorCodes.MARKETPLACE_MODEL_NOT_FOUND });
    await expect(
      apply.execute({ ...input, seat: { features: ["CONTACTS"] } }),
    ).rejects.toBeInstanceOf(ForbiddenError);
    expect(tags.rows.size).toBe(0);
  });
});
