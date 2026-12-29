import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import { bulkVisibility, type BulkActor } from "../../domain/bulk-visibility";
import type { IBulkDashboard } from "../../domain/repository/bulk-repository.interface";
@injectable()
export class MarkBulkSeenUseCase {
  constructor(
    @inject(DI_TOKENS.BulkDashboard) private readonly store: IBulkDashboard,
  ) {}
  execute(actor: BulkActor, id: string) {
    return this.store.markSeen(bulkVisibility(actor), id);
  }
}
