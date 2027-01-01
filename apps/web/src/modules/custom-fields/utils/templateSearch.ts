import type { CustomFieldTemplate } from "@/modules/custom-fields/domain/entities/CustomField";

import { normalizeSearch as normalize } from "@/shared/utils/string/normalizeSearch";
export { normalize };

export function searchTemplates(
  templates: CustomFieldTemplate[],
  search: string,
) {
  const term = normalize(search);
  if (!term) return templates;
  return templates.filter(({ name, description, fields }) =>
    [name, description, ...fields.map((field) => field.label)].some(
      (value) => value && normalize(value).includes(term),
    ),
  );
}
