import type { MarketplaceModelDTO, TagColor } from "@pingo/shared-types";

/** A tag of a model. A label has one color in the whole catalog. */
export interface ModelTag {
  label: string;
  color: TagColor;
}

/** A model of the catalog: the same for every account, and kept in code. */
export type MarketplaceModel = Omit<MarketplaceModelDTO, "lastApplied">;
