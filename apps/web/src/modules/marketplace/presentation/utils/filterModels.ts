import type { MarketplaceArea } from "@pingo/shared-types";
import type { MarketplaceModel } from "@/modules/marketplace/domain/entities/MarketplaceModel";

export type AreaFilter = MarketplaceArea | "all";

const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** By name, description or what is inside, whatever the case and accents. */
export function filterModels(
  models: MarketplaceModel[],
  search: string,
  area: AreaFilter,
): MarketplaceModel[] {
  const term = normalize(search);
  return models.filter(
    (model) =>
      (area === "all" || model.area === area) &&
      (!term ||
        [
          model.name,
          model.description,
          ...(model.stages ?? []).map(({ name }) => name),
          ...(model.fieldTemplates ?? []).flatMap(({ name, fields }) =>
            // A kit is found by the models inside, not by each field.
            model.kind === "customFields"
              ? fields.map(({ label }) => label)
              : [name],
          ),
          ...(model.lostReasons ?? []),
          ...(model.tags ?? []).map(({ label }) => label),
        ].some((text) => normalize(text).includes(term))),
  );
}
