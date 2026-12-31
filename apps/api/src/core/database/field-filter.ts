import type {
  CustomFieldType,
  FieldConditionDTO,
  FieldFilterDTO,
  StandardFilterField,
} from "@kacto/shared-types";
import { Prisma } from "@generated/prisma/client";
import { containsPattern, searchFold } from "@shared/util/search-terms";

type Kind = "contact" | "deal";
type Sql = Prisma.Sql;
const sql = Prisma.sql;

function compare(column: Sql, { operator, value, to }: FieldConditionDTO): Sql {
  switch (operator) {
    case "contains":
      return sql`${column} LIKE ${containsPattern(String(value))}`;
    case "notContains":
      return sql`${column} NOT LIKE ${containsPattern(String(value))}`;
    case "eq":
      return sql`${column} = ${value}`;
    case "neq":
      return sql`${column} <> ${value}`;
    case "gt":
      return sql`${column} > ${value}`;
    case "lt":
      return sql`${column} < ${value}`;
    case "between":
      return sql`${column} BETWEEN ${value} AND ${to}`;
  }
}

function text(column: Sql, condition: FieldConditionDTO): Sql {
  return compare(sql`search_fold(${column})`, {
    ...condition,
    value: searchFold(String(condition.value)),
  });
}

function phone(column: Sql, condition: FieldConditionDTO): Sql {
  return compare(sql`ltrim(${column}, '+')`, {
    ...condition,
    value: String(condition.value).replace(/\D/g, ""),
  });
}

/** Prisma timestamps are UTC without a zone. Convert the two local midnights
 * independently, so even a 23- or 25-hour day is a whole day. */
function timestamp(
  column: Sql,
  { operator, value, to }: FieldConditionDTO,
  zone: string,
): Sql {
  const start = sql`(${value}::date::timestamp AT TIME ZONE ${zone} AT TIME ZONE 'UTC')`;
  const end = sql`((${to ?? value}::date + 1)::timestamp AT TIME ZONE ${zone} AT TIME ZONE 'UTC')`;
  if (operator === "gt") return sql`${column} >= ${end}`;
  if (operator === "lt") return sql`${column} < ${start}`;
  const inside = sql`(${column} >= ${start} AND ${column} < ${end})`;
  return operator === "neq" ? sql`NOT ${inside}` : inside;
}

function standard(
  kind: Kind,
  field: StandardFilterField,
  condition: FieldConditionDTO,
  zone: string,
): Sql {
  switch (field) {
    case "name":
      return text(sql`c.name`, condition);
    case "email":
      return text(sql`c.email`, condition);
    case "source":
      return compare(sql`c.source::text`, condition);
    case "phone":
      return sql`EXISTS (SELECT 1 FROM phone p
      WHERE p.id = c.phone_id AND p.account_id = c.account_id
        AND ${phone(sql`p.e164`, condition)})`;
    case "stageName":
      return sql`EXISTS (SELECT 1 FROM pipeline_stage s
        WHERE s.deleted_at IS NULL AND s.id = d.stage_id AND s.account_id = d.account_id
        AND ${text(sql`s.name`, condition)})`;
    case "pipelineName":
      return sql`EXISTS (SELECT 1 FROM pipeline pl
        WHERE pl.deleted_at IS NULL AND pl.id = d.pipeline_id AND pl.account_id = d.account_id
        AND ${text(sql`pl.name`, condition)})`;
    case "createdAt":
      return timestamp(
        kind === "contact" ? sql`c.created_at` : sql`d.created_at`,
        condition,
        zone,
      );
    case "updatedAt":
      return timestamp(
        kind === "contact" ? sql`c.updated_at` : sql`d.updated_at`,
        condition,
        zone,
      );
    case "closedAt":
      return timestamp(sql`d.closed_at`, condition, zone);
    case "stageEnteredAt":
      return timestamp(sql`d.stage_entered_at`, condition, zone);
    case "status":
      return compare(sql`d.status::text`, condition);
    case "stageId":
      return compare(sql`d.stage_id`, condition);
    case "lostReason":
      return text(sql`d.lost_reason`, condition);
    case "valueCents":
      return compare(sql`d.value_cents`, condition);
  }
}

export function plainRichTextSql(scalar: Sql): Sql {
  return sql`btrim(replace(replace(replace(replace(replace(
        regexp_replace(regexp_replace(${scalar}, '</(p|li|h[1-6])>|<br[^>]*>', ' ', 'gi'), '<[^>]*>', '', 'g'),
        '&nbsp;', ' '), '&lt;', '<'), '&gt;', '>'), '&quot;', '"'), '&amp;', '&'))`;
}

function answer(type: CustomFieldType, condition: FieldConditionDTO): Sql {
  const scalar = sql`(v.value #>> '{}')`;
  switch (type) {
    case "MULTI_OPTION": {
      const has = sql`v.value @> jsonb_build_array(${condition.value}::text)`;
      return condition.operator === "contains" ? has : sql`NOT (${has})`;
    }
    case "NUMBER":
    case "MONETARY":
      // The planner can test values of other types before checking the field id.
      return compare(
        sql`(CASE WHEN jsonb_typeof(v.value) = 'number' THEN v.value::numeric END)`,
        condition,
      );
    case "RICH_TEXT":
      return text(plainRichTextSql(scalar), condition);
    case "TEXT":
      return text(scalar, condition);
    case "PHONE":
      return phone(scalar, condition);
    case "DATE":
    case "HOUR":
    case "OPTION":
      return compare(scalar, condition);
  }
}

/** EXISTS keeps one row per record, including when several conditions use
 * the same template. A negative test still needs a visible, answered field.
 * The type from the wire must agree with the field's immutable stored type. */
function predicate(condition: FieldConditionDTO, zone: string): Sql {
  const { field, kind } = condition;
  if (typeof field === "string") return standard(kind, field, condition, zone);
  const tables =
    kind === "contact"
      ? sql`contact_custom_value v JOIN contact_custom_template l ON l.contact_id = v.contact_id
        AND v.contact_id = c.id AND v.account_id = c.account_id`
      : sql`deal_custom_value v JOIN deal_custom_template l ON l.deal_id = v.deal_id
        AND v.deal_id = d.id AND v.account_id = d.account_id`;
  return sql`EXISTS (SELECT 1 FROM ${tables}
    JOIN custom_field f ON f.id = v.field_id AND f.template_id = l.template_id
    JOIN custom_field_template t ON t.id = f.template_id
    WHERE v.field_id = ${field.id} AND f.type::text = ${field.type}
      AND l.account_id = v.account_id AND f.account_id = v.account_id AND t.account_id = v.account_id
      AND l.deleted_at IS NULL AND NOT (v.field_id = ANY(l.hidden_field_ids))
      AND f.deleted_at IS NULL AND t.deleted_at IS NULL AND t.archived_at IS NULL
      AND ${answer(field.type, condition)})`;
}

/** Appended to an already account-scoped contact (c) or deal (d) query. */
export function fieldFilterSql(kind: Kind, fields?: FieldFilterDTO): Sql {
  if (!fields) return Prisma.empty;
  const join = fields.match === "all" ? " AND " : " OR ";
  const own: Sql[] = [];
  const related: Sql[] = [];
  for (const condition of fields.conditions) {
    const group = condition.kind === kind ? own : related;
    group.push(predicate(condition, fields.timeZone ?? "UTC"));
  }
  // Scope all rules to the same linked row. Keeping EXISTS within the OR
  // also lets a contact with no deals match a contact condition.
  if (related.length) {
    const rules = Prisma.join(related, join);
    own.push(
      kind === "contact"
        ? sql`EXISTS (SELECT 1 FROM deal d WHERE d.deleted_at IS NULL AND d.contact_id = c.id
          AND d.account_id = c.account_id AND (${rules}))`
        : sql`EXISTS (SELECT 1 FROM contact c WHERE c.id = d.contact_id
          AND c.account_id = d.account_id AND c.deleted_at IS NULL AND (${rules}))`,
    );
  }
  return sql`AND (${Prisma.join(own, join)})`;
}
