import { inject, injectable } from "tsyringe";
import {
  cursorScope,
  scopedCursor,
  decodeCursor,
  encodeCursor,
} from "@shared/util/page-cursor";
import type { PageQuery } from "@shared/util/created-page";
import { PAGE_SIZE, type ScheduledMessagesPage } from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import { failureTextIn } from "@modules/conversations/application/service/scheduled-message-errors";
import type { IScheduledMessagesRepository } from "@modules/conversations/domain/repository/scheduled-messages-repository.interface";

/**
 * What a chat shows above its composer: its messages that wait and the ones
 * that failed, the earliest first. A chat of another account, or one that
 * does not exist, has none.
 */
@injectable()
export class ListScheduledMessagesUseCase {
  constructor(
    @inject(DI_TOKENS.ScheduledMessagesRepository)
    private readonly scheduled: IScheduledMessagesRepository,
  ) {}

  async execute(
    accountId: string,
    chatId: string,
    language: string,
    query: PageQuery = {},
    withSummary = true,
  ): Promise<ScheduledMessagesPage> {
    const { rows, meta } = await scheduledPage(
      this.scheduled,
      accountId,
      chatId,
      query,
    );
    const errorText = failureTextIn(language);
    const summary =
      withSummary && !query.cursor && meta.nextCursor
        ? await this.scheduled.openSummary(accountId, chatId)
        : undefined;
    return {
      items: rows.map((row) => row.toJSON(errorText)),
      meta,
      ...(summary && { summary }),
    };
  }
}

export async function scheduledPage(
  repository: IScheduledMessagesRepository,
  accountId: string,
  chatId: string,
  { cursor, limit = PAGE_SIZE }: PageQuery,
) {
  const scope = scopedCursor(cursorScope("scheduled", accountId, chatId));
  const found = await repository.listOpenByChat(accountId, chatId, {
    take: limit + 1,
    ...(cursor && { after: decodeCursor(scope.decode(cursor)) }),
  });
  const rows = found.slice(0, limit);
  const last = rows.at(-1);
  const nextCursor =
    found.length > limit && last
      ? scope.encode(encodeCursor({ at: last.scheduledAt, id: last.id }))
      : null;
  return { rows, meta: { mode: "cursor" as const, limit, nextCursor } };
}
