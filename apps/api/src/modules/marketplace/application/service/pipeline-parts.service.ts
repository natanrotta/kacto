import { inject, injectable } from "tsyringe";
import {
  type MarketplacePartDTO,
  type MarketplacePipelineDTO,
  type MarketplaceStageDTO,
} from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { AppliedPart } from "@modules/marketplace/domain/entity/marketplace-application.entity";
import {
  type ModelContents,
  pipelinePart,
} from "@modules/marketplace/domain/value-object/marketplace-model";
import { matchPart, matchingParts } from "@modules/marketplace/util/match-part";
import { CreatePipelineUseCase } from "@modules/pipeline/application/use-case/pipelines";
import { Pipeline } from "@modules/pipeline/domain/entity/pipeline.entity";
import type { IPipelinesRepository } from "@modules/pipeline/domain/repository/pipelines-repository.interface";

const asDrawn = ({ name, color }: MarketplaceStageDTO) => ({ name, color });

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
    previous?: AppliedPart[],
  ): Promise<MarketplacePartDTO[]> {
    const named = await this.named(accountId, pipelines, previous);
    return named.map(({ name, label, stages, found }) => ({
      key: pipelinePart(name),
      type: "pipeline",
      label,
      stages: Pipeline.initialStages(stages).map(asDrawn),
      isNew: !found,
    }));
  }

  /** `chosen.name` is for a model that is one pipeline; the group is for every
   *  one. */
  async apply(
    accountId: string,
    { kind, pipelines, previous }: ModelContents,
    chosen: { name?: string; groupId?: string },
  ): Promise<AppliedPart[]> {
    const parts: AppliedPart[] = [];
    for (const { name, label, stages, found } of await this.named(
      accountId,
      pipelines,
      previous,
      kind === "pipeline" ? chosen.name : undefined,
    )) {
      if (found) {
        parts.push({
          key: pipelinePart(name),
          type: "pipeline",
          label,
          stages: [],
          isNew: false,
          id: found.id,
        });
        continue;
      }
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

  private async named(
    accountId: string,
    pipelines: MarketplacePipelineDTO[],
    previous?: AppliedPart[],
    chosen?: string,
  ) {
    if (pipelines.length === 0) return [];
    const existing = await matchingParts(
      (after) => this.pipelines.listNames(accountId, after),
      pipelines,
      previous,
      "pipeline",
      chosen,
    );
    return pipelines.map((pipeline) => {
      const found = matchPart(
        existing,
        previous,
        "pipeline",
        pipelinePart(pipeline.name),
        pipeline.name,
        chosen,
      );
      return { ...pipeline, label: found?.name ?? pipeline.name, found };
    });
  }
}
