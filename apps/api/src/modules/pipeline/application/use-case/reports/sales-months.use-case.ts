import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { ISalesClosing } from "../../../domain/repository/sales-closing.interface";
import type { SalesAdjustmentDTO } from "@kacto/shared-types";
@injectable()
export class SalesMonthsUseCase {
  constructor(
    @inject(DI_TOKENS.SalesClosing) private readonly repo: ISalesClosing,
  ) {}
  read(accountId: string) {
    return this.repo.read(accountId);
  }
  async configure(accountId: string, zone: string) {
    await this.repo.configure(accountId, zone);
    return this.repo.read(accountId);
  }
  async adjust(accountId: string, actorId: string, data: SalesAdjustmentDTO) {
    await this.repo.adjust(accountId, actorId, data);
    return this.repo.read(accountId);
  }
}
