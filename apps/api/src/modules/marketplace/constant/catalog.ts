import type { MarketplaceModel } from "@modules/marketplace/domain/value-object/marketplace-model";
import { FIELD_MODELS } from "./field-models";
import { LOST_REASON_PACKS } from "./lost-reason-packs";
import { PIPELINES } from "./pipelines";
import { TAG_PACKS } from "./tag-packs";

/** Every model, in the order the marketplace shows them. A key is never
 *  reused nor renamed: the applications of the accounts refer to it. */
export const MARKETPLACE_MODELS: readonly MarketplaceModel[] = [
  ...PIPELINES,
  ...FIELD_MODELS,
  ...LOST_REASON_PACKS,
  ...TAG_PACKS,
];
