import { inject, injectable } from "tsyringe";
import type { MarketplaceModelDetailDTO } from "@pingo/shared-types";
import { ModelContentsService } from "@modules/marketplace/application/service/model-contents.service";
import { usableModel } from "@modules/marketplace/application/service/usable-model";
import {
  blockedFor,
  contentsOf,
  creatableBy,
  describeModel,
  type MarketplaceSeat,
} from "@modules/marketplace/domain/value-object/marketplace-model";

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
    const contents = contentsOf(model);
    const { parts, fieldRoom, agentRoom } = await this.contents.plan(
      accountId,
      creatableBy(seat, contents),
    );
    return {
      model: describeModel(model),
      parts: [...parts, ...blockedFor(seat, contents)],
      fieldRoom,
      agentRoom,
    };
  }
}
