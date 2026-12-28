import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import { usableModel } from "@modules/marketplace/application/service/usable-model";
import type { IMarketplaceApplicationsRepository } from "@modules/marketplace/domain/repository/marketplace-applications-repository.interface";
import type { MarketplaceSeat } from "@modules/marketplace/domain/value-object/marketplace-model";

@injectable()
export class UninstallMarketplaceModelUseCase {
  constructor(
    @inject(DI_TOKENS.MarketplaceApplicationsRepository)
    private readonly applications: IMarketplaceApplicationsRepository,
  ) {}

  async execute(
    accountId: string,
    seat: MarketplaceSeat,
    key: string,
  ): Promise<void> {
    usableModel(key, seat);
    await this.applications.uninstall(accountId, key);
  }
}
