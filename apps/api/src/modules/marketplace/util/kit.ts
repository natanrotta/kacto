import type {
  MarketplaceFieldTemplateDTO,
  MarketplaceTagDTO,
} from "@kacto/shared-types";
import type {
  MarketplaceEmail,
  MarketplaceModel,
} from "@modules/marketplace/domain/value-object/marketplace-model";
import { FIELD_MODELS } from "@modules/marketplace/constant/field-models";
import { HTML_EMAILS } from "@modules/marketplace/constant/html-emails";
import { TAG_PACKS } from "@modules/marketplace/constant/tag-packs";
import { TEXT_EMAILS } from "@modules/marketplace/constant/text-emails";

/** A model by its key; one that does not exist breaks the start of the app. */
export const modelOf = (
  models: readonly MarketplaceModel[],
  key: string,
): MarketplaceModel => {
  const model = models.find((each) => each.key === key);
  if (!model) throw new Error(`${key} is not in the catalog`);
  return model;
};

/** The custom fields a kit has inside, by the keys of their models. */
export const fieldTemplatesOf = (
  keys: string[],
): MarketplaceFieldTemplateDTO[] =>
  keys.flatMap((key) => modelOf(FIELD_MODELS, key).fieldTemplates ?? []);

/** The e-mails a series or a kit has inside, by the keys of their models. */
export const emailsOf = (keys: string[]): MarketplaceEmail[] =>
  keys.flatMap(
    (key) => modelOf([...TEXT_EMAILS, ...HTML_EMAILS], key).emails ?? [],
  );

/** The tags of the packs, each label once. */
export function tagsOf(keys: string[]): MarketplaceTagDTO[] {
  const tags = new Map<string, MarketplaceTagDTO>();
  for (const tag of keys.flatMap((key) => modelOf(TAG_PACKS, key).tags ?? []))
    if (!tags.has(tag.label)) tags.set(tag.label, tag);
  return [...tags.values()];
}
