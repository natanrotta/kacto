import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { ChangeOrigin } from "@modules/activity/domain/value-object/actor";
import type { IPipelinesRepository } from "@modules/pipeline/domain/repository/pipelines-repository.interface";
import { pipelineNotFound } from "@modules/pipeline/domain/value-object/pipeline-errors";

import type { RetirePipelineDTO } from "@kacto/shared-types";
@injectable()
export class DeletePipelineUseCase {
  constructor(
    @inject(DI_TOKENS.PipelinesRepository)
    private readonly pipelines: IPipelinesRepository,
  ) {}

  preview(accountId: string, id: string) {
    return this.pipelines.retirement(accountId, id);
  }
  async execute(
    accountId: string,
    id: string,
    origin: ChangeOrigin,
    approval?: RetirePipelineDTO,
  ): Promise<void> {
    if (!(await this.pipelines.delete(accountId, id, origin, approval)))
      throw pipelineNotFound();
  }
}
