import { inject, injectable } from "tsyringe";
import type { AiActionVia } from "@pingo/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { IAiActionsRepository } from "@modules/ai-actions/domain/repository/ai-actions-repository.interface";
import type { ILoggerProvider } from "@shared/provider/logger-provider.interface";

export interface CloseHandoffsInput {
  accountId: string;
  /** The chat or the deal the user became the assignee of. */
  target: { chatId: string } | { dealId: string };
  userId: string;
  via?: AiActionVia;
}

/**
 * The user took a chat or a deal: whatever handoff waited for it is answered,
 * however the user took it (Assumir, the selector, or by sending a message).
 * Best effort: taking the work never fails for the history's sake.
 */
@injectable()
export class CloseHandoffsUseCase {
  constructor(
    @inject(DI_TOKENS.AiActionsRepository)
    private readonly actions: IAiActionsRepository,
    @inject(DI_TOKENS.LoggerProvider)
    private readonly logger: ILoggerProvider,
  ) {}

  async execute({
    accountId,
    target,
    userId,
    via = "dashboard",
  }: CloseHandoffsInput): Promise<number> {
    try {
      let closed = 0;
      let after: string | undefined;
      const take = 100;
      for (;;) {
        const open = await this.actions.findOpenHandoffs(accountId, target, {
          take,
          ...(after && { after }),
        });
        if (!open.length) return closed;
        closed += await this.actions.assumeHandoffs(
          accountId,
          target,
          open.map((row) => row.id),
          userId,
          via,
        );
        if (open.length < take) return closed;
        after = open.at(-1)!.id;
      }
    } catch (error) {
      this.logger.error(
        { err: error, accountId, target },
        "open handoffs not closed",
      );
      return 0;
    }
  }
}
