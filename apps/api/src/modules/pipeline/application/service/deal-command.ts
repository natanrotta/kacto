import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { ChangeOrigin } from "@modules/activity/domain/value-object/actor";
import type {
  IDealHistory,
  DealRevision,
  DealDependencies,
} from "@modules/pipeline/domain/provider/deal-history.interface";
import { ConflictError, ForbiddenError } from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";
import {
  UpdateDealUseCase,
  SetDealTagsUseCase,
  MoveDealUseCase,
} from "../use-case/deals";

@injectable()
export class DealCommand {
  constructor(
    @inject(DI_TOKENS.DealHistory) private history: IDealHistory,
    @inject(UpdateDealUseCase) private update: UpdateDealUseCase,
    @inject(SetDealTagsUseCase) private tags: SetDealTagsUseCase,
    @inject(MoveDealUseCase) private mover: MoveDealUseCase,
  ) {}
  move(
    accountId: string,
    id: string,
    origin: ChangeOrigin,
    stageId: string,
    fromStageId?: string,
  ) {
    return this.run(accountId, id, null, fromStageId, () =>
      this.mover.execute({ accountId, id, origin, stageId }),
    );
  }
  observe(accountId: string, id: string, dependencies: DealDependencies) {
    return this.history.revision(accountId, id, dependencies, false);
  }
  run<T>(
    accountId: string,
    id: string,
    expected: DealRevision | null | undefined,
    fromStageId: string | undefined,
    run: () => Promise<T>,
  ) {
    return this.history.atomic(async () => {
      const now = await this.history.revision(
        accountId,
        id,
        expected?.dependencies ?? {},
        true,
      );
      if (
        expected &&
        now &&
        (expected.routing !== now.routing ||
          expected.owner !== now.owner ||
          expected.authority !== now.authority ||
          (expected.dependencies.agentId && !now.authority))
      )
        throw new ForbiddenError(
          "The deal assignment or routing changed",
          undefined,
          ErrorCodes.AGENT_NOT_ASSIGNEE,
        );
      if (
        (expected &&
          (!now ||
            expected.contact !== now.contact ||
            expected.facts !== now.facts ||
            expected.stage !== now.stage ||
            expected.status !== now.status)) ||
        (now &&
          fromStageId !== undefined &&
          (now.stage !== fromStageId || now.status !== "OPEN"))
      )
        throw new ConflictError(
          "CONTEXT_STALE: refresh the deal before acting.",
          undefined,
          ErrorCodes.CONTEXT_STALE,
        );
      return run();
    });
  }
  edit(
    accountId: string,
    id: string,
    origin: ChangeOrigin,
    valueCents: number | null | undefined,
    tagIds: string[] | undefined,
  ) {
    return this.history.atomic(async () => {
      const common = { accountId, id, origin };
      if (valueCents !== undefined) {
        const card = await this.update.execute({ ...common, valueCents });
        if (tagIds === undefined) return card;
      }
      if (!tagIds) throw new ConflictError("Missing edit");
      return this.tags.execute({ ...common, tagIds });
    });
  }
}
