import { randomUUID } from "node:crypto";
import type { AssigneeDTO } from "@kacto/shared-types";
import { DealNote } from "@modules/pipeline/domain/entity/deal-note.entity";
import type {
  IDealNotesRepository,
  NewDealNote,
} from "@modules/pipeline/domain/repository/deal-notes-repository.interface";

/** The notes in the order they came. `authors` names them, by id. */
export class InMemoryDealNotesRepository implements IDealNotesRepository {
  // A monotonic test clock keeps successive writes distinct under fake timers.
  private lastWrite = 0;
  readonly authors = new Map<string, AssigneeDTO>();
  private readonly rows: {
    accountId: string;
    dealId: string;
    note: DealNote;
  }[] = [];

  async create(
    accountId: string,
    { dealId, author, text }: NewDealNote,
  ): Promise<DealNote> {
    const id = author?.type === "agent" ? author.agentId : author?.userId;
    this.lastWrite = Math.max(Date.now(), this.lastWrite + 1);
    const note = new DealNote({
      id: randomUUID(),
      dealId,
      text,
      author: (id && this.authors.get(id)) || null,
      createdAt: new Date(this.lastWrite),
    });
    this.rows.unshift({ accountId, dealId, note });
    return note;
  }

  async listByDeals(
    accountId: string,
    dealIds: string[],
    limit: number,
    before?: { at: Date; id: string },
  ) {
    return this.of(accountId, dealIds)
      .sort(
        (a, b) =>
          b.toJSON().createdAt.localeCompare(a.toJSON().createdAt) ||
          a.id.localeCompare(b.id),
      )
      .filter(
        (n) =>
          !before ||
          n.toJSON().createdAt < before.at.toISOString() ||
          (n.toJSON().createdAt === before.at.toISOString() &&
            n.id > before.id),
      )
      .slice(0, limit);
  }

  async findByIds(accountId: string, dealId: string, ids: string[]) {
    return this.of(accountId, [dealId]).filter(({ id }) => ids.includes(id));
  }

  private of(accountId: string, dealIds: string[]): DealNote[] {
    return this.rows
      .filter(
        (row) => row.accountId === accountId && dealIds.includes(row.dealId),
      )
      .map(({ note }) => note);
  }
}
