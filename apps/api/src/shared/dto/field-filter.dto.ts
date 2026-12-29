import { z } from "zod";
import {
  CONTACT_FILTER_FIELDS,
  CONTACT_SOURCES,
  CUSTOM_FIELD_TYPES,
  DEAL_FILTER_FIELDS,
  DEAL_STATUSES,
  FIELD_OPERATORS,
  FIELD_OPERATORS_BY_TYPE,
  FILTER_FIELD_TYPES,
  MAX_CUSTOM_FIELD_CENTS,
  MAX_CUSTOM_FIELD_NUMBER,
  MAX_FIELD_CONDITIONS,
  MAX_FILTER_TEXT_LENGTH,
  type FieldConditionDTO,
} from "@kacto/shared-types";
import { timeZone } from "./time-zone";

const day = z
  .string()
  .date()
  .refine((value) => !value.startsWith("0000-"));
const id = z.string().uuid();

function fits({
  kind,
  field,
  operator,
  value,
  to,
}: FieldConditionDTO): boolean {
  const allowed =
    kind === "contact" ? CONTACT_FILTER_FIELDS : DEAL_FILTER_FIELDS;
  if (typeof field === "string" && !allowed.some((key) => key === field))
    return false;
  const type =
    typeof field === "string" ? FILTER_FIELD_TYPES[field] : field.type;
  if (!FIELD_OPERATORS_BY_TYPE[type].includes(operator)) return false;
  if (operator !== "between" && to !== undefined) return false;
  switch (type) {
    case "DATE":
      return (
        typeof value === "string" &&
        day.safeParse(value).success &&
        (operator !== "between" || (to !== undefined && to >= value))
      );
    case "HOUR":
      return (
        typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value)
      );
    case "NUMBER":
      return (
        typeof value === "number" && Math.abs(value) <= MAX_CUSTOM_FIELD_NUMBER
      );
    case "MONETARY":
      return (
        typeof value === "number" &&
        Number.isInteger(value) &&
        value >= 0 &&
        value <= MAX_CUSTOM_FIELD_CENTS
      );
    case "OPTION":
    case "MULTI_OPTION":
      if (field === "source")
        return z.enum(CONTACT_SOURCES).safeParse(value).success;
      if (field === "status")
        return z.enum(DEAL_STATUSES).safeParse(value).success;
      return id.safeParse(value).success;
    case "PHONE":
      return (
        typeof value === "string" &&
        /^[+0-9().\s-]+$/.test(value) &&
        /\d/.test(value)
      );
    default:
      return typeof value === "string";
  }
}

const condition = z
  .object({
    kind: z.enum(["contact", "deal"]),
    field: z.union([
      z.enum([...CONTACT_FILTER_FIELDS, ...DEAL_FILTER_FIELDS]),
      z.object({ id, type: z.enum(CUSTOM_FIELD_TYPES) }).strict(),
    ]),
    operator: z.enum(FIELD_OPERATORS),
    value: z.union([
      z
        .string()
        .trim()
        .min(1)
        .max(MAX_FILTER_TEXT_LENGTH)
        .refine((text) => !text.includes("\0")),
      z.number().finite(),
    ]),
    to: day.optional(),
  })
  .strict()
  .refine(fits, "Invalid operator or value for this field");

export const fieldFilterSchema = z
  .object({
    match: z.enum(["all", "any"]),
    conditions: z.array(condition).min(1).max(MAX_FIELD_CONDITIONS),
    timeZone: timeZone.optional(),
  })
  .strict();
