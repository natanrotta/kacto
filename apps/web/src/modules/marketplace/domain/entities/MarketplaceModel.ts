import type {
  ApplyMarketplaceModelRequestDTO,
  MarketplaceApplicationDTO,
  MarketplaceFieldDTO,
  MarketplaceFieldRoomDTO,
  MarketplaceModelDetailDTO,
  MarketplaceModelDTO,
  MarketplacePartDTO,
} from "@pingo/shared-types";

export type MarketplaceModel = MarketplaceModelDTO;
export type MarketplaceModelDetail = MarketplaceModelDetailDTO;
export type MarketplaceField = MarketplaceFieldDTO;
export type MarketplaceFieldRoom = MarketplaceFieldRoomDTO;
/** With its id once it is in the account. */
export type MarketplacePart = MarketplacePartDTO & { id?: string };
export type MarketplaceApplication = MarketplaceApplicationDTO;
export type ApplyModelInput = ApplyMarketplaceModelRequestDTO;
