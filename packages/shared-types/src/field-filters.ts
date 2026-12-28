import type { CustomFieldType } from "./custom-fields.js";

export const MAX_FIELD_CONDITIONS = 10;
export const MAX_FILTER_TEXT_LENGTH = 200;
export const FIELD_OPERATORS = [
  "contains",
  "notContains",
  "eq",
  "neq",
  "gt",
  "lt",
  "between",
] as const;
export type FieldOperator = (typeof FIELD_OPERATORS)[number];

const text = ["contains", "notContains", "eq", "neq"] as const;
const ordered = ["eq", "neq", "gt", "lt"] as const;
export const FIELD_OPERATORS_BY_TYPE: Record<
  CustomFieldType,
  readonly FieldOperator[]
> = {
  TEXT: text,
  RICH_TEXT: text,
  PHONE: text,
  NUMBER: ordered,
  MONETARY: ordered,
  DATE: [...ordered, "between"],
  HOUR: ordered,
  OPTION: ["eq", "neq"],
  MULTI_OPTION: ["contains", "notContains"],
};

export const CONTACT_FILTER_FIELDS = [
  "name",
  "email",
  "phone",
  "source",
  "createdAt",
  "updatedAt",
] as const;
export const DEAL_FILTER_FIELDS = [
  "valueCents",
  "status",
  "stageId",
  "lostReason",
  "stageEnteredAt",
  "closedAt",
  "createdAt",
  "updatedAt",
  "stageName",
  "pipelineName",
] as const;

export type StandardFilterField =
  | (typeof CONTACT_FILTER_FIELDS)[number]
  | (typeof DEAL_FILTER_FIELDS)[number];
export const FILTER_FIELD_TYPES = {
  name: "TEXT",
  email: "TEXT",
  phone: "PHONE",
  source: "OPTION",
  createdAt: "DATE",
  updatedAt: "DATE",
  valueCents: "MONETARY",
  status: "OPTION",
  stageId: "OPTION",
  stageName: "TEXT",
  pipelineName: "TEXT",
  lostReason: "TEXT",
  stageEnteredAt: "DATE",
  closedAt: "DATE",
} as const satisfies Record<StandardFilterField, CustomFieldType>;

export interface FieldConditionDTO {
  /** A template can be linked to both records with independent answers. */
  kind: "contact" | "deal";
  field: StandardFilterField | { id: string; type: CustomFieldType };
  operator: FieldOperator;
  /** Option id (one even for membership), cents, number, YYYY-MM-DD, HH:MM or text. */
  value: string | number;
  /** Inclusive final day for 'between' only. */
  to?: string;
}

/** Combined with existing filters by AND. Missing values never satisfy a condition.
 * For contacts, "all" requires a single related deal to match every deal rule. */
export interface FieldFilterDTO {
  match: "all" | "any";
  conditions: FieldConditionDTO[];
  /** IANA time zone for timestamp fields. Calendar dates never shift. */
  timeZone?: string;
}
