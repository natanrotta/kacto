import { inject, injectable } from "tsyringe";
import type { MarketplaceModelDetailDTO } from "@pingo/shared-types";
import { TagPackService } from "@modules/marketplace/application/service/tag-pack.service";
import {
  type MarketplaceSeat,
  usableModel,
} from "@modules/marketplace/application/service/usable-model";

/** A model, and what applying it to this account would do now. */
@injectable()
export class GetMarketplaceModelUseCase {
  constructor(
    @inject(TagPackService) private readonly tagPacks: TagPackService,
  ) {}

  async execute(
    accountId: string,
    seat: MarketplaceSeat,
    key: string,
  ): Promise<MarketplaceModelDetailDTO> {
    const model = usableModel(key, seat);
    return { model, parts: await this.tagPacks.plan(accountId, model.tags) };
  }
}
