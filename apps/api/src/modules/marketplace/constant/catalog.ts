import type { MarketplaceModel } from "@modules/marketplace/domain/value-object/marketplace-model";
import { TAG_PACKS } from "./tag-packs";

/** Every model, in the order the marketplace shows them. A key is never
 *  reused nor renamed: the applications of the accounts refer to it. */
export const MARKETPLACE_MODELS: readonly MarketplaceModel[] = [...TAG_PACKS];
