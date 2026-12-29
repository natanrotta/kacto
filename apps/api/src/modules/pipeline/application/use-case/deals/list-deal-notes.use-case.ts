import { cursorScope } from "@shared/util/page-cursor";
import { readPosition, scopedPage } from "@shared/util/scoped-page";
import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { DealNoteDTO } from "@kacto/shared-types";
import type { IDealNotesRepository } from "@modules/pipeline/domain/repository/deal-notes-repository.interface";

export interface ListDealNotesInput {
  accountId: string;
  dealIds: string[];
  limit: number;
}

/** The last notes of some deals together, the newest first; none of a deal
 *  that is not the account's. */
@injectable()
export class ListDealNotesUseCase {
  constructor(
    @inject(DI_TOKENS.DealNotesRepository)
    private readonly notes: IDealNotesRepository,
  ) {}

  async page({
    accountId,
    dealId,
    limit,
    cursor,
  }: {
    accountId: string;
    dealId: string;
    limit: number;
    cursor?: string | undefined;
  }) {
    const scope = cursorScope("deal-notes", accountId, dealId);
    const rows = await this.notes.listByDeals(
      accountId,
      [dealId],
      limit + 1,
      readPosition(scope, cursor),
    );
    const { items, nextCursor } = scopedPage(
      scope,
      rows.map((row) => row.toJSON()),
      limit,
      (n) => n.createdAt,
    );
    return { notes: items, nextCursor };
  }

  async execute({
    accountId,
    dealIds,
    limit,
  }: ListDealNotesInput): Promise<DealNoteDTO[]> {
    const notes = await this.notes.listByDeals(accountId, dealIds, limit);
    return notes.map((note) => note.toJSON());
  }
}
