import { type CalendarAccess } from "@modules/ai-actions/domain/value-object/calendar-visibility";
import { inject, injectable } from "tsyringe";
import type { AiActionsSummaryDTO } from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { IAiActionsRepository } from "@modules/ai-actions/domain/repository/ai-actions-repository.interface";

/** How much waits for the user: the badge of the menu. */
@injectable()
export class GetAiSummaryUseCase {
  constructor(
    @inject(DI_TOKENS.AiActionsRepository)
    private readonly actions: IAiActionsRepository,
  ) {}

  async execute(
    accountId: string,
    includeCalendar: CalendarAccess = false,
  ): Promise<AiActionsSummaryDTO> {
    return {
      pending: await this.actions.countPending(accountId, includeCalendar),
    };
  }
}
