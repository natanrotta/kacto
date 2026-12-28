import { inject, injectable } from "tsyringe";
import {
  type MarketplacePartDTO,
  type MarketplacePipelineDTO,
  type MarketplaceStageDTO,
  MAX_PIPELINE_NAME_LENGTH,
} from "@pingo/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { AppliedPart } from "@modules/marketplace/domain/entity/marketplace-application.entity";
import {
  type ModelContents,
  pipelinePart,
} from "@modules/marketplace/domain/value-object/marketplace-model";
import { freeName } from "@modules/marketplace/util/free-name";
import { CreatePipelineUseCase } from "@modules/pipeline/application/use-case/pipelines";
import { Pipeline } from "@modules/pipeline/domain/entity/pipeline.entity";
import type { IPipelinesRepository } from "@modules/pipeline/domain/repository/pipelines-repository.interface";

const asDrawn = ({ name, color }: MarketplaceStageDTO) => ({ name, color });

/** The pipelines of a model: always new ones, each under a name that is
 *  free. */
@injectable()
export class PipelinePartsService {
  constructor(
    @inject(DI_TOKENS.PipelinesRepository)
    private readonly pipelines: IPipelinesRepository,
    @inject(CreatePipelineUseCase)
    private readonly createPipeline: CreatePipelineUseCase,
  ) {}

  async plan(
    accountId: string,
    pipelines: MarketplacePipelineDTO[],
  ): Promise<MarketplacePartDTO[]> {
    const named = await this.named(accountId, pipelines);
    return named.map(({ name, label, stages }) => ({
      key: pipelinePart(name),
      type: "pipeline",
      label,
      stages: Pipeline.initialStages(stages).map(asDrawn),
      isNew: true,
    }));
  }

  /** `chosen.name` is for a model that is one pipeline; the group is for every
   *  one. */
  async apply(
    accountId: string,
    { kind, pipelines }: ModelContents,
    chosen: { name?: string; groupId?: string },
  ): Promise<AppliedPart[]> {
    const parts: AppliedPart[] = [];
    for (const { name, label, stages } of await this.named(
      accountId,
      pipelines,
    )) {
      const created = await this.createPipeline.execute({
        accountId,
        name: (kind === "pipeline" && chosen.name) || label,
        groupId: chosen.groupId,
        stages,
      });
      parts.push({
        key: pipelinePart(name),
        type: "pipeline",
        label: created.pipeline.name,
        stages: created.stages.map(asDrawn),
        isNew: true,
        id: created.pipeline.id,
      });
    }
    return parts;
  }

  /** Each pipeline with the free name it gets. */
  private async named(accountId: string, pipelines: MarketplacePipelineDTO[]) {
    if (pipelines.length === 0) return [];
    const taken = await this.pipelines.listNames(accountId);
    return pipelines.map((pipeline) => ({
      ...pipeline,
      label: freeName(pipeline.name, taken, MAX_PIPELINE_NAME_LENGTH),
    }));
  }
}
