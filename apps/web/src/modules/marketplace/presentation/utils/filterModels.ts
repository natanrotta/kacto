import {
  type MarketplaceArea,
  type MarketplaceEmailIntent,
  renderEmailSubject,
} from "@pingo/shared-types";
import type { MarketplaceModel } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { type EmailShape, emailShapeOf } from "./emailShape";

export interface ModelFilters {
  search: string;
  area: MarketplaceArea | "all";
  /** The last two are only of the e-mails: the other kinds pass. */
  shape: EmailShape | "all";
  intent: MarketplaceEmailIntent | "all";
}

export const NO_FILTERS: ModelFilters = {
  search: "",
  area: "all",
  shape: "all",
  intent: "all",
};

const NOBODY = { name: null, email: null, phone: null };

const normalize = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

/** By name, description or what is inside, whatever the case and accents. */
export function filterModels(
  models: MarketplaceModel[],
  { search, area, shape, intent }: ModelFilters,
): MarketplaceModel[] {
  const term = normalize(search);
  return models.filter(
    (model) =>
      (area === "all" || model.area === area) &&
      (model.kind !== "emails" ||
        ((shape === "all" || emailShapeOf(model) === shape) &&
          (intent === "all" || model.intent === intent))) &&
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
          ...(model.emails ?? []).flatMap(({ name, subject }) => [
            name,
            // As it is read: "contato" does not find the variable of the name.
            renderEmailSubject(subject, NOBODY),
          ]),
        ].some((text) => normalize(text).includes(term))),
  );
}
