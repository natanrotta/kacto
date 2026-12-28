import type { MarketplaceModel } from "@modules/marketplace/domain/value-object/marketplace-model";
import { AGENTS } from "./agents";
import { EMAIL_SERIES } from "./email-series";
import { FIELD_MODELS } from "./field-models";
import { HTML_EMAILS } from "./html-emails";
import { KITS } from "./kits";
import { LOST_REASON_PACKS } from "./lost-reason-packs";
import { PIPELINES } from "./pipelines";
import { TAG_PACKS } from "./tag-packs";
import { TEXT_EMAILS } from "./text-emails";

/** Every model, in the order the marketplace shows them. A key is never
 *  reused nor renamed: the applications of the accounts refer to it. */
export const MARKETPLACE_MODELS: readonly MarketplaceModel[] = [
  ...KITS,
  ...PIPELINES,
  ...FIELD_MODELS,
  ...LOST_REASON_PACKS,
  ...TAG_PACKS,
  ...EMAIL_SERIES,
  ...TEXT_EMAILS,
  ...HTML_EMAILS,
  ...AGENTS,
];
