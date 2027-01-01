import { cursorScope } from "@shared/util/page-cursor";
import { readPosition, scopedPage } from "@shared/util/scoped-page";
import type { EventReader } from "@modules/activity/domain/value-object/event-reader";
import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { AccountHistoryDTO } from "@kacto/shared-types";
import type { IAccountEventsRepository } from "@modules/activity/domain/repository/account-events-repository.interface";
import { historyLimit } from "@modules/activity/domain/value-object/history-limit";
import type { IDealNotesRepository } from "@modules/pipeline/domain/repository/deal-notes-repository.interface";
import type { IDealsRepository } from "@modules/pipeline/domain/repository/deals-repository.interface";
import { dealNotFound } from "@modules/pipeline/domain/value-object/pipeline-errors";

export interface GetDealHistoryInput {
  accountId: string;
  dealId: string;
  limit?: number | undefined;
  page?: {
    reader: EventReader;
    cursor?: string | undefined;
    from?: Date;
    to?: Date;
  };
}

/** What happened to a deal, the newest first, with the notes written in it. */
@injectable()
export class GetDealHistoryUseCase {
  constructor(
    @inject(DI_TOKENS.DealsRepository)
    private readonly deals: IDealsRepository,
    @inject(DI_TOKENS.AccountEventsRepository)
    private readonly events: IAccountEventsRepository,
    @inject(DI_TOKENS.DealNotesRepository)
    private readonly notes: IDealNotesRepository,
  ) {}

  async execute({
    accountId,
    dealId,
    limit,
    page,
  }: GetDealHistoryInput): Promise<
    AccountHistoryDTO & { nextCursor?: string | null }
  > {
    if (!(await this.deals.findById(accountId, dealId))) throw dealNotFound();
    const size = historyLimit(limit);
    const scope = cursorScope(
      "deal-history",
      accountId,
      dealId,
      page?.reader.types,
      page?.reader.channels,
      ...(page?.from || page?.to ? [page.from, page.to] : []),
    );
    const lines = page
      ? await this.events.listByDeal(accountId, dealId, size + 1, {
          types: page.reader.types,
          channels: page.reader.channels,
          before: readPosition(scope, page.cursor),
          ...(page.from && { from: page.from }),
          ...(page.to && { to: page.to }),
        })
      : await this.events.listByDeal(accountId, dealId, size);
    const { items: events, nextCursor } = scopedPage(
      scope,
      lines.map((event) => event.toJSON()),
      size,
      (row) => row.occurredAt,
    );
    const notes = await this.notes.findByIds(
      accountId,
      dealId,
      events.flatMap((event) =>
        event.type === "deal.note_added" ? [event.payload.noteId] : [],
      ),
    );
    return {
      events,
      ...(page && { nextCursor }),
      notes: Object.fromEntries(notes.map(({ id, text }) => [id, text])),
    };
  }
}
