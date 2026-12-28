import { MAX_FIELD_CONDITIONS, type FieldFilterDTO } from "@pingo/shared-types";
import { fieldFilterSchema } from "./field-filter.dto";

const id = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const schema = fieldFilterSchema;
const text = {
  kind: "contact",
  field: "name",
  operator: "contains",
  value: " Ana ",
};
const date = {
  kind: "contact",
  field: "createdAt",
  operator: "between",
  value: "2026-02-01",
};

describe("field filter", () => {
  it("checks the record, the field type and the wire contract", () => {
    const filter = {
      match: "all",
      conditions: [text, { ...date, to: date.value }],
    };
    const parsed = schema.parse(filter);
    expectTypeOf(parsed).toEqualTypeOf<FieldFilterDTO>();
    expect(parsed.conditions[0]?.value).toBe("Ana");
    const deal = {
      match: "any",
      conditions: [
        { kind: "deal", field: "status", operator: "neq", value: "WON" },
        { kind: "deal", field: "valueCents", operator: "gt", value: 0 },
        {
          kind: "deal",
          field: { id, type: "MULTI_OPTION" },
          operator: "notContains",
          value: id,
        },
      ],
    };
    expect(schema.parse(deal)).toEqual(deal);
    expect(
      schema.safeParse({ ...deal, conditions: [text, ...deal.conditions] })
        .success,
    ).toBe(true);
  });

  it.each([
    { ...text, field: "account_id" },
    { ...text, field: "status", operator: "eq", value: "OPEN" },
    { ...text, kind: "deal" },
    { ...text, kind: undefined },
    { ...text, kind: "account" },
    { ...text, field: { id: "bad", type: "TEXT" } },
    { ...text, value: " " },
    { ...text, value: 42 },
    { ...text, value: "a\0b" },
    { ...text, field: "phone", value: "++" },
    { ...text, operator: "gt" },
    { ...text, to: date.value },
    date,
    { ...date, to: "2026-02-29" },
    { ...date, to: "2026-01-31" },
    {
      kind: "contact",
      field: { id, type: "NUMBER" },
      operator: "gt",
      value: "10",
    },
    {
      kind: "contact",
      field: { id, type: "MONETARY" },
      operator: "eq",
      value: 1.5,
    },
    {
      kind: "contact",
      field: { id, type: "HOUR" },
      operator: "lt",
      value: "24:01",
    },
    {
      kind: "contact",
      field: { id, type: "OPTION" },
      operator: "eq",
      value: "blue",
    },
  ])("rejects %j", (entry) => {
    expect(
      schema.safeParse({ match: "any", conditions: [entry] }).success,
    ).toBe(false);
  });

  it("bounds the group and rejects unknown zones", () => {
    for (const conditions of [[], Array(MAX_FIELD_CONDITIONS + 1).fill(text)])
      expect(schema.safeParse({ match: "all", conditions }).success).toBe(
        false,
      );
    expect(
      schema.safeParse({ match: "all", conditions: [text], timeZone: "bad" })
        .success,
    ).toBe(false);
  });
});
