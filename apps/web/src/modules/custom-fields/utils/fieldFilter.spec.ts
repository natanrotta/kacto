import { describe, expect, it } from "vitest";
import type { CustomFieldType, FieldConditionDTO } from "@pingo/shared-types";
import { conditionProblem, emptyCondition, operatorKey } from "./fieldFilter";

const choice = (type: CustomFieldType) => ({
  kind: "contact" as const,
  field: { id: "a", type },
  type,
  label: "Score",
  group: "CRM",
  search: "score crm",
  options: [],
});

describe("field filter drafts", () => {
  it("keeps zero, partial phone numbers and localized operator keys", () => {
    const number = choice("NUMBER");
    const rule = emptyCondition(number);
    expect(conditionProblem(rule, number)).toBe("empty");
    expect(conditionProblem({ ...rule, value: 0 }, number)).toBeNull();
    expect(
      conditionProblem({ ...rule, value: "(48) 91" }, choice("PHONE")),
    ).toBeNull();
    expect(conditionProblem({ ...rule, value: "++" }, choice("PHONE"))).toBe(
      "invalid",
    );
    expect(operatorKey("HOUR", "gt")).toBe("filter.after");
    expect(operatorKey("DATE", "lt")).toBe("filter.before");
    expect(operatorKey("MONETARY", "lt")).toBe("filter.operators.lt");
  });

  it("requires two complete ordered days and includes a one-day range", () => {
    const date = choice("DATE");
    const rule: FieldConditionDTO = {
      ...emptyCondition(date),
      operator: "between",
      value: "2026-06-01",
    };
    expect(conditionProblem(rule, date)).toBe("empty");
    expect(conditionProblem({ ...rule, to: "2026-06-31" }, date)).toBe(
      "invalidEnd",
    );
    expect(conditionProblem({ ...rule, to: "2026-05-31" }, date)).toBe(
      "reversed",
    );
    expect(conditionProblem({ ...rule, to: "2026-06-01" }, date)).toBeNull();
  });

  it("never silently applies a missing field or option", () => {
    const option = choice("MULTI_OPTION");
    const rule = { ...emptyCondition(option), value: "id" };
    expect(rule.operator).toBe("contains");
    expect(conditionProblem(rule)).toBe("unavailable");
    expect(conditionProblem(rule, option)).toBe("unavailable");
    expect(
      conditionProblem(rule, {
        ...option,
        options: [{ id: "id", label: "VIP", isArchived: false }],
      }),
    ).toBeNull();
  });
});
