import { HomeQuerySchema } from "./home.dto";

describe("Home filters", () => {
  const timeZone = "America/Sao_Paulo";
  it("accepts a single day and scoped filters without trusting account fields", () => {
    const data = {
      timeZone,
      from: "2026-04-05",
      to: "2026-04-05",
      assignee: "none",
      minDays: "7",
    };
    expect(HomeQuerySchema.parse({ ...data, accountId: "other" })).toEqual(
      data,
    );
  });
  it.each([
    { from: "2026-03-01" },
    { from: "2026-02-29", to: "2026-03-01" },
    { from: "2026-04-06", to: "2026-04-05" },
    { from: "2025-01-01", to: "2026-01-02" },
    { agentId: "other" },
    { minDays: "-1" },
  ])("rejects malformed or unbounded filter %o", (filter) => {
    expect(HomeQuerySchema.safeParse({ timeZone, ...filter }).success).toBe(
      false,
    );
  });
});
