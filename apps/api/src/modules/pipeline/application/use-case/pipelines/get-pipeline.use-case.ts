import { inject, injectable } from "tsyringe";
import type { PipelineDetailDTO } from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import { pipelineDetail } from "@modules/pipeline/application/service/pipeline-detail";
import type { IPipelineGroupsRepository } from "@modules/pipeline/domain/repository/pipeline-groups-repository.interface";
import type { IPipelineStagesRepository } from "@modules/pipeline/domain/repository/pipeline-stages-repository.interface";
import type { IPipelinesRepository } from "@modules/pipeline/domain/repository/pipelines-repository.interface";
import { pipelineNotFound } from "@modules/pipeline/domain/value-object/pipeline-errors";

@injectable()
export class GetPipelineUseCase {
  constructor(
    @inject(DI_TOKENS.PipelineGroupsRepository)
    private readonly groups: IPipelineGroupsRepository,
    @inject(DI_TOKENS.PipelinesRepository)
    private readonly pipelines: IPipelinesRepository,
    @inject(DI_TOKENS.PipelineStagesRepository)
    private readonly stages: IPipelineStagesRepository,
  ) {}

  /** Stage details for an already scoped list, in board order. */
  async stagesByPipeline(accountId: string, ids: string[]) {
    const result = new Map<string, PipelineDetailDTO["stages"]>();
    if (!ids.length) return result;
    const [stages, counts] = await Promise.all([
      this.stages.listByPipelines(accountId, ids),
      this.stages.countDeals(accountId, ids),
    ]);
    for (const stage of stages) {
      const rows = result.get(stage.pipelineId) ?? [];
      rows.push({ ...stage.toJSON(), dealCount: counts.get(stage.id) ?? 0 });
      result.set(stage.pipelineId, rows);
    }
    return result;
  }

  async execute(accountId: string, id: string): Promise<PipelineDetailDTO> {
    const pipeline = await this.pipelines.findById(accountId, id);
    if (!pipeline) throw pipelineNotFound();
    const [group, stages, dealCounts] = await Promise.all([
      this.groups.findById(accountId, pipeline.groupId),
      this.stages.listByPipeline(accountId, id),
      this.stages.countDeals(accountId, id),
    ]);
    // Deleted with the group between the two reads: gone for the caller too.
    if (!group) throw pipelineNotFound();
    return pipelineDetail(pipeline, group, stages, dealCounts);
  }
}
