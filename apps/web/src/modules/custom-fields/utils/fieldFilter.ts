import { isDay } from "@/shared/utils/date/isDay";
import {
  FIELD_OPERATORS_BY_TYPE,
  type FieldConditionDTO,
  type FieldOperator,
  type CustomFieldType,
} from "@kacto/shared-types";
import type { FilterChoice } from "@/modules/custom-fields/hooks/useFilterFields";
import { hasOptions, isBlank, isValidValue } from "./fieldValue";

export function emptyCondition({
  kind,
  field,
  type,
}: FilterChoice): FieldConditionDTO {
  return {
    kind,
    field,
    operator: FIELD_OPERATORS_BY_TYPE[type][0]!,
    value: "",
  };
}

/** Preserve zero and allow partial phone numbers for substring searches. */
export function conditionProblem(
  { operator, value, to }: FieldConditionDTO,
  choice?: FilterChoice,
) {
  if (!choice) return "unavailable";
  if (isBlank(value)) return "empty";
  if (typeof value === "string" && value.includes("\0")) return "invalid";
  if (choice.type === "PHONE") {
    if (!/^[+0-9().\s-]+$/.test(String(value)) || !/\d/.test(String(value)))
      return "invalid";
  } else if (!isValidValue(choice.type, value)) return "invalid";
  if (
    hasOptions(choice.type) &&
    !choice.options.some((option) => option.id === value)
  )
    return "unavailable";
  if (operator === "between") {
    if (!to) return "empty";
    if (!isDay(to)) return "invalidEnd";
    if (to < String(value)) return "reversed";
  }
  return null;
}

export function operatorKey(type: CustomFieldType, key: FieldOperator) {
  if (type === "DATE" || type === "HOUR") {
    if (key === "lt") return "filter.before";
    if (key === "gt") return "filter.after";
  }
  return `filter.operators.${key}` as const;
}
