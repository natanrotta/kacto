import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import type { MarketplaceModel } from "@/modules/marketplace/domain/entities/MarketplaceModel";

export const MODEL_PARAM = "model";
export const TAB_PARAM = "tab";

/** Opens a model over the tab of its kind. */
export const modelPath = ({
  kind,
  key,
}: Pick<MarketplaceModel, "kind" | "key">): string =>
  `${ROUTE_PATHS.marketplace}?${TAB_PARAM}=${kind}&${MODEL_PARAM}=${key}`;
