import { inject, injectable } from "tsyringe";
import {
  type MarketplacePartDTO,
  type MarketplaceStageDTO,
  MAX_PIPELINE_NAME_LENGTH,
} from "@pingo/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { AppliedPart } from "@modules/marketplace/domain/entity/marketplace-application.entity";
import {
  type ModelContents,
  PIPELINE_PART,
} from "@modules/marketplace/domain/value-object/marketplace-model";
import { freeName } from "@modules/marketplace/util/free-name";
import { CreatePipelineUseCase } from "@modules/pipeline/application/use-case/pipelines";
import { Pipeline } from "@modules/pipeline/domain/entity/pipeline.entity";
import type { IPipelinesRepository } from "@modules/pipeline/domain/repository/pipelines-repository.interface";

const asDrawn = ({ name, color }: MarketplaceStageDTO) => ({ name, color });

type ModelPipeline = NonNullable<ModelContents["pipeline"]>;

/** The pipeline of a model: always a new one, under a name that is free. */
@injectable()
export class PipelinePartService {
  constructor(
    @inject(DI_TOKENS.PipelinesRepository)
    private readonly pipelines: IPipelinesRepository,
    @inject(CreatePipelineUseCase)
    private readonly createPipeline: CreatePipelineUseCase,
  ) {}

  async plan(
    accountId: string,
    { name, stages }: ModelPipeline,
  ): Promise<MarketplacePartDTO> {
    return {
      key: PIPELINE_PART,
      type: "pipeline",
      label: await this.freeNameOf(accountId, name),
      stages: Pipeline.initialStages(stages).map(asDrawn),
      isNew: true,
    };
  }

  async apply(
    accountId: string,
    { name, stages }: ModelPipeline,
    chosen: { name?: string; groupId?: string },
  ): Promise<AppliedPart> {
    const created = await this.createPipeline.execute({
      accountId,
      name: chosen.name ?? (await this.freeNameOf(accountId, name)),
      groupId: chosen.groupId,
      stages,
    });
    return {
      key: PIPELINE_PART,
      type: "pipeline",
      label: created.pipeline.name,
      stages: created.stages.map(asDrawn),
      isNew: true,
      id: created.pipeline.id,
    };
  }

  private async freeNameOf(accountId: string, name: string): Promise<string> {
    return freeName(
      name,
      await this.pipelines.listNames(accountId),
      MAX_PIPELINE_NAME_LENGTH,
    );
  }
}
