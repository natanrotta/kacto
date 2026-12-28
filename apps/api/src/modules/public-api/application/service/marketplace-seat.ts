import { normalizeSeatFeatures } from "@pingo/shared-types";
import type { MarketplaceSeat } from "@modules/marketplace/domain/value-object/marketplace-model";

/** Who a connection is for the marketplace: the modules it has and never an
 *  ADMIN, whoever authorized it. So a model of agents is not for it, and a kit
 *  comes without them: an agent creates no other. */
export const connectionSeat = (
  features: readonly string[] = [],
): MarketplaceSeat => ({
  features: normalizeSeatFeatures(features),
  role: "USER",
});
