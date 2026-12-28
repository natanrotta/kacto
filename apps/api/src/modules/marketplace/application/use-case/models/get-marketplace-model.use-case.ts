import { inject, injectable } from "tsyringe";
import type { MarketplaceModelDetailDTO } from "@pingo/shared-types";
import { ModelContentsService } from "@modules/marketplace/application/service/model-contents.service";
import { usableModel } from "@modules/marketplace/application/service/usable-model";
import {
  canCreatePart,
  contentsOf,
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
    const { parts, fieldRoom } = await this.contents.plan(
      accountId,
      contentsOf(model),
    );
    return {
      model,
      parts: parts.map((part) =>
        canCreatePart(part.type, seat) ? part : { ...part, isBlocked: true },
      ),
      fieldRoom,
    };
  }
}
