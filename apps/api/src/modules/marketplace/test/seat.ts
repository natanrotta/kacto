import type { AccountSeatDTO, PlatformFeature } from "@pingo/shared-types";
import type { MarketplaceSeat } from "@modules/marketplace/domain/value-object/marketplace-model";

export const seatOf = (
  features: PlatformFeature[],
  role: AccountSeatDTO["role"] = "USER",
): MarketplaceSeat => ({ features, role });
