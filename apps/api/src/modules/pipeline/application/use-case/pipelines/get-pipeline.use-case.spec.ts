import { pipelineWorld } from "@modules/pipeline/test/pipeline-world";
import { ErrorCodes } from "@shared/error/error-codes";
import { GetPipelineUseCase } from "./get-pipeline.use-case";

describe("GetPipelineUseCase", () => {
  it("reads an origin with its group and stages, and is 404 for another account", async () => {
    const { groups, pipelines, stages } = pipelineWorld();
    const sut = new GetPipelineUseCase(groups, pipelines, stages);
    const main = await groups.ensureDefault("a");
    const { pipeline } = await pipelines.create("a", {
      groupId: main.id,
      name: "Inbound",
    });
    const second = await pipelines.create("a", {
      groupId: main.id,
      name: "Outbound",
    });
    const read = vi.spyOn(stages, "listByPipelines");
    const count = vi.spyOn(stages, "countDeals");
    const ids = [pipeline.id, second.pipeline.id];
    const details = await sut.stagesByPipeline("a", ids);
    expect(read).toHaveBeenCalledExactlyOnceWith("a", ids);
    expect(count).toHaveBeenCalledExactlyOnceWith("a", ids);
    expect(
      details.get(second.pipeline.id)?.map((stage) => stage.position),
    ).toEqual([0, 1]);
    expect((await sut.stagesByPipeline("b", ids)).size).toBe(0);
    const detail = await sut.execute("a", pipeline.id);
    expect(detail.group.id).toBe(main.id);
    expect(detail.stages.map((stage) => stage.position)).toEqual([0, 1]);
    await expect(sut.execute("b", pipeline.id)).rejects.toMatchObject({
      statusCode: 404,
      code: ErrorCodes.PIPELINE_NOT_FOUND,
    });
  });
});
