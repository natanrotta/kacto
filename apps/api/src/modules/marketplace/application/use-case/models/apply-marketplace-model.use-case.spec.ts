import type { InMemoryTagsRepository } from "@modules/contacts/test/in-memory-tags.repository";
import { InMemoryMarketplaceApplicationsRepository } from "@modules/marketplace/test/in-memory-marketplace-applications.repository";
import { modelContents } from "@modules/marketplace/test/model-contents.factory";
import { ErrorCodes, ForbiddenError } from "@shared/error";
import { mockLoggerProvider } from "@test/mocks";
import { ApplyMarketplaceModelUseCase } from "./apply-marketplace-model.use-case";

describe("ApplyMarketplaceModelUseCase", () => {
  let world: ReturnType<typeof modelContents>;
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
    world = modelContents();
    tags = world.tags;
    applications = new InMemoryMarketplaceApplicationsRepository();
    apply = new ApplyMarketplaceModelUseCase(
      applications,
      world.contents,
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

  describe("a pipeline", () => {
    const sale = {
      ...input,
      seat: { features: ["PIPELINE" as const] },
      key: "pipeline-venda",
    };
    const stagesOf = (pipelineId: string | undefined) =>
      [...world.stages.rows.values()]
        .filter((stage) => stage.pipelineId === pipelineId)
        .sort((a, b) => a.position - b.position)
        .map(({ name, kind }) => [name, kind]);

    it("is made in the default group with its stages in order and its lost reasons", async () => {
      const { parts } = await apply.execute(sale);
      const [pipeline, ...reasons] = parts;
      expect(pipeline).toMatchObject({
        key: "pipeline",
        type: "pipeline",
        label: "Venda",
        isNew: true,
      });
      const stages = stagesOf(pipeline?.id);
      expect(stages.at(0)).toEqual(["Base", "ENTRY"]);
      expect(stages.at(-1)).toEqual(["Concluído", "EXIT"]);
      expect(pipeline?.type === "pipeline" && pipeline.stages).toEqual(
        stages.map(([name]) => ({ name, color: expect.any(String) })),
      );
      expect(stages.length).toBeGreaterThan(2);
      expect(reasons.length).toBeGreaterThan(0);
      expect(reasons.map(({ label }) => label)).toEqual(
        [...world.reasons.rows.values()].map(({ label }) => label),
      );
      const [group] = await world.groups.list("a-1");
      expect(group?.isDefault).toBe(true);
    });

    it("takes the name and the group of the preview, and the next free name without one", async () => {
      const group = await world.groups.create("a-1", {
        name: "Comercial",
        color: "teal",
        emoji: "💼",
      });
      const named = await apply.execute({
        ...sale,
        names: { pipeline: "Vendas SP" },
        groupId: group.id,
      });
      expect(named.parts[0]?.label).toBe("Vendas SP");
      expect([...world.pipelines.rows.values()][0]?.groupId).toBe(group.id);
      await apply.execute({ ...sale, requestId: "r-2" });
      const third = await apply.execute({ ...sale, requestId: "r-3" });
      expect(third.parts[0]?.label).toBe("Venda 2");
    });

    it("refuses a taken name and a group of another account", async () => {
      await apply.execute(sale);
      await expect(
        apply.execute({
          ...sale,
          requestId: "r-2",
          names: { pipeline: "VENDA" },
        }),
      ).rejects.toMatchObject({ code: ErrorCodes.PIPELINE_NAME_TAKEN });
      const theirs = await world.groups.create("b", {
        name: "Deles",
        color: "teal",
        emoji: "💼",
      });
      await expect(
        apply.execute({ ...sale, requestId: "r-3", groupId: theirs.id }),
      ).rejects.toMatchObject({ code: ErrorCodes.PIPELINE_GROUP_NOT_FOUND });
      expect(world.pipelines.rows.size).toBe(1);
    });

    it("reuses a lost reason the account has, and leaves out the skipped ones", async () => {
      const { parts } = await apply.execute(sale);
      const [first, second] = parts.slice(1);
      const again = await apply.execute({
        ...sale,
        requestId: "r-2",
        skip: ["pipeline", second?.key ?? ""],
      });
      expect(again.parts[0]).toEqual({ ...first, isNew: false });
      expect(again.parts.map(({ key }) => key)).not.toContain(second?.key);
      expect(world.pipelines.rows.size).toBe(1);
      expect(world.reasons.rows.size).toBe(parts.length - 1);
    });
  });
});
