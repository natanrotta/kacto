import { inject, injectable } from "tsyringe";
import type { MarketplaceModelDTO } from "@pingo/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import { usableModels } from "@modules/marketplace/application/service/usable-model";
import {
  describeModel,
  type MarketplaceSeat,
} from "@modules/marketplace/domain/value-object/marketplace-model";
import type { IMarketplaceApplicationsRepository } from "@modules/marketplace/domain/repository/marketplace-applications-repository.interface";

@injectable()
export class ListMarketplaceModelsUseCase {
  constructor(
    @inject(DI_TOKENS.MarketplaceApplicationsRepository)
    private readonly applications: IMarketplaceApplicationsRepository,
  ) {}

  async execute(
    accountId: string,
    seat: MarketplaceSeat,
  ): Promise<{ models: MarketplaceModelDTO[] }> {
    const last = new Map(
      (await this.applications.lastByModel(accountId)).map(
        ({ modelKey, at, by }) => [modelKey, { at: at.toISOString(), by }],
      ),
    );
    return {
      models: usableModels(seat).map((model) => ({
        ...describeModel(model),
        lastApplied: last.get(model.key) ?? null,
      })),
    };
  }
}
