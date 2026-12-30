import { pipelineWorld } from "@modules/pipeline/test/pipeline-world";
import { ErrorCodes } from "@shared/error/error-codes";
import { UpdatePipelineUseCase } from "./update-pipeline.use-case";

describe("UpdatePipelineUseCase", () => {
  it("keeps layouts on their own pipeline across renames", async () => {
    const { groups, pipelines } = pipelineWorld();
    const sut = new UpdatePipelineUseCase(groups, pipelines);
    const { id: groupId } = await groups.ensureDefault("a");
    const {
      pipeline: { id },
    } = await pipelines.create("a", { groupId, name: "A" });
    const other = await pipelines.create("a", { groupId, name: "B" });
    await sut.execute({ accountId: "a", id, cardFields: ["age"] });
    await expect(
      sut.execute({ accountId: "b", id, cardFields: [] }),
    ).rejects.toMatchObject({ statusCode: 404 });
    expect(
      (await sut.execute({ accountId: "a", id, name: "C" })).cardFields,
    ).toEqual(["age"]);
    expect(
      (await pipelines.findById("a", other.pipeline.id))?.toJSON().cardFields,
    ).toBeUndefined();
  });

  it("renames and moves an origin after the new group's last one", async () => {
    const { groups, pipelines } = pipelineWorld();
    const sut = new UpdatePipelineUseCase(groups, pipelines);
    const main = await groups.ensureDefault("a");
    const sales = await groups.create("a", {
      name: "Vendas",
      color: "teal",
      emoji: "💼",
    });
    await pipelines.create("a", { groupId: sales.id, name: "Eventos" });
    const { pipeline } = await pipelines.create("a", {
      groupId: main.id,
      name: "Inbound",
    });
    await expect(
      sut.execute({
        accountId: "a",
        id: pipeline.id,
        name: "Indicações",
        groupId: sales.id,
      }),
    ).resolves.toMatchObject({
      name: "Indicações",
      groupId: sales.id,
      position: 1,
    });
  });

  it("refuses another account's group or origin, and a taken name", async () => {
    const { groups, pipelines } = pipelineWorld();
    const sut = new UpdatePipelineUseCase(groups, pipelines);
    const main = await groups.ensureDefault("a");
    const other = await groups.ensureDefault("b");
    const { pipeline } = await pipelines.create("a", {
      groupId: main.id,
      name: "Inbound",
    });
    await pipelines.create("a", { groupId: main.id, name: "Eventos" });
    await expect(
      sut.execute({ accountId: "a", id: pipeline.id, groupId: other.id }),
    ).rejects.toMatchObject({ code: ErrorCodes.PIPELINE_GROUP_NOT_FOUND });
    await expect(
      sut.execute({ accountId: "b", id: pipeline.id, name: "X" }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: ErrorCodes.PIPELINE_NOT_FOUND,
    });
    await expect(
      sut.execute({ accountId: "a", id: pipeline.id, name: "eventos" }),
    ).rejects.toMatchObject({ code: ErrorCodes.PIPELINE_NAME_TAKEN });
  });
});
