import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { IConversationsRepository } from "@modules/conversations/domain/repository/conversations-repository.interface";
import type { IJobQueue, ILoggerProvider } from "@shared/provider";
import { NotFoundError } from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";

@injectable()
export class SetServiceUseCase {
  constructor(
    @inject(DI_TOKENS.ConversationsRepository)
    private readonly conversations: IConversationsRepository,
    @inject(DI_TOKENS.JobQueue) private readonly queue: IJobQueue,
    @inject(DI_TOKENS.LoggerProvider) private readonly logger: ILoggerProvider,
  ) {}

  async execute(
    accountId: string,
    chatId: string,
    userId: string,
    closed: boolean,
  ): Promise<void> {
    if (
      await this.conversations.setService(accountId, chatId, userId, closed)
    ) {
      await this.queue
        .enqueue("chat-history", {}, { key: "timeline" })
        .catch(() =>
          this.logger.warn(
            { job: "chat-history" },
            "projection deferred to sweep",
          ),
        );
      return;
    }
    throw new NotFoundError(
      "Chat not found",
      undefined,
      ErrorCodes.CHAT_NOT_FOUND,
    );
  }
}
