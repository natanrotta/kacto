import { inject, injectable } from "tsyringe";
import {
  cursorScope,
  scopedCursor,
  decodeCursor,
  encodeCursor,
} from "@shared/util/page-cursor";
import type {
  AccountScheduleFilters,
  AccountScheduledMessageDTO,
  CursorPage,
} from "@kacto/shared-types";
import { createdPage, type PageQuery } from "@shared/util/created-page";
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

  async account(
    accountId: string,
    deviceIds: readonly string[] | undefined,
    language: string,
    query: PageQuery & AccountScheduleFilters,
  ): Promise<CursorPage<AccountScheduledMessageDTO>> {
    const { search, from, to } = query;
    const resource =
      from || to
        ? cursorScope("account-scheduled", from, to)
        : "account-scheduled";
    const page = createdPage(resource, accountId, query);
    const { before, take } = page.window;
    const rows = await this.scheduled.listOpenByAccount(accountId, deviceIds, {
      take,
      ...(search && { search }),
      ...(from && { from: new Date(`${from}T00:00:00-03:00`) }),
      ...(to && { to: new Date(`${to}T23:59:59.999-03:00`) }),
      ...(before && { after: before }),
    });
    const errorText = failureTextIn(language);
    const items = rows.slice(0, page.limit).map(({ message, ...chat }) => ({
      ...message.toJSON(errorText),
      ...chat,
    }));
    return page.result(
      items,
      rows.length > page.limit,
      (item) => item.scheduledAt,
    );
  }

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
    const [nextWaiting] =
      summary?.waiting && !rows.some((row) => row.status === "SCHEDULED")
        ? await this.scheduled.listOpenByChat(accountId, chatId, {
            take: 1,
            waitingOnly: true,
          })
        : [];
    return {
      ...(nextWaiting && { nextWaiting: nextWaiting.toJSON(errorText) }),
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
