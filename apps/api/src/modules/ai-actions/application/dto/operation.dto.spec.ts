import { operationCommand } from "./operation.dto";
it("accepts a single catalog field and limits an operation picker to 20", () => {
  const parse = (field: string, limit: number) =>
    operationCommand.safeParse({ action: "choices", query: { field, limit } });
  expect(parse("agentId", 20).success).toBe(true);
  expect(parse("agentId", 21).success).toBe(false);
  expect(parse("unknown", 20).success).toBe(false);
  expect(
    operationCommand.safeParse({ action: "get", accountId: "foreign" }).success,
  ).toBe(false);
});
