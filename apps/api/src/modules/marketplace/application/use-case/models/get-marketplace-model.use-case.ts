import { inject, injectable } from "tsyringe";
import type { MarketplaceModelDetailDTO } from "@pingo/shared-types";
import { ModelContentsService } from "@modules/marketplace/application/service/model-contents.service";
import {
  type MarketplaceSeat,
  usableModel,
} from "@modules/marketplace/application/service/usable-model";
import { contentsOf } from "@modules/marketplace/domain/value-object/marketplace-model";

/** A model, and what applying it to this account would do now. */
@injectable()
export class GetMarketplaceModelUseCase {
  constructor(
    @inject(ModelContentsService)
    private readonly contents: ModelContentsService,
  ) {}

  async execute(
    accountId: string,
    seat: MarketplaceSeat,
    key: string,
  ): Promise<MarketplaceModelDetailDTO> {
    const model = usableModel(key, seat);
    return {
      model,
      parts: await this.contents.plan(accountId, contentsOf(model)),
    };
  }
}
