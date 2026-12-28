import {
  type AccountSeatDTO,
  canUseMarketplaceKind,
} from "@pingo/shared-types";
import { MARKETPLACE_MODELS } from "@modules/marketplace/constant/catalog";
import type { MarketplaceModel } from "@modules/marketplace/domain/value-object/marketplace-model";
import { ErrorCodes, ForbiddenError, NotFoundError } from "@shared/error";

export type MarketplaceSeat = Pick<AccountSeatDTO, "features">;

/** The models of the kinds the seat can create on their own screens. */
export const usableModels = (seat: MarketplaceSeat): MarketplaceModel[] =>
  MARKETPLACE_MODELS.filter(({ kind }) => canUseMarketplaceKind(kind, seat));

export function usableModel(
  key: string,
  seat: MarketplaceSeat,
): MarketplaceModel {
  const model = MARKETPLACE_MODELS.find((each) => each.key === key);
  if (!model)
    throw new NotFoundError(
      "Marketplace model not found",
      undefined,
      ErrorCodes.MARKETPLACE_MODEL_NOT_FOUND,
    );
  if (!canUseMarketplaceKind(model.kind, seat))
    throw new ForbiddenError("Module unavailable");
  return model;
}
