import { campaignOptionsQuery } from "./campaign-options.dto";

describe("campaignOptionsQuery", () => {
  const cursor = {
    at: "2025-01-01T00:00:00.000Z",
    id: "27a0b7d4-ffef-4ef5-a3a6-7a9ccaf66cce",
  };

  it("accepts the first page, trims search and preserves both cursor fields", () => {
    expect(campaignOptionsQuery.parse({})).toEqual({});
    expect(
      campaignOptionsQuery.parse({ search: "  abc ", cursor, limit: 20 }),
    ).toEqual({ search: "abc", cursor, limit: 20 });
  });

  it("accepts up to 100 selected IDs separately from browsing", () => {
    const ids = Array.from({ length: 100 }, (_, i) => "campaign-" + i);
    expect(campaignOptionsQuery.parse({ ids })).toEqual({ ids });
    expect(
      campaignOptionsQuery.safeParse({ ids: [...ids, "extra"] }).success,
    ).toBe(false);
  });

  it.each([
    { ids: [] },
    { ids: ["a/b"] },
    { ids: ["a"], cursor },
    { ids: ["a"], search: "term" },
    { ids: ["a"], limit: 1 },
    { cursor: { ...cursor, at: "today" } },
    { cursor: { ...cursor, id: "bad" } },
    { search: "a".repeat(201) },
    { limit: "1" },
    { limit: 0 },
    { limit: 21 },
    { limit: 1.2 },
    { accountId: "foreign" },
  ])("rejects an invalid or ambiguous request %#", (input) => {
    expect(campaignOptionsQuery.safeParse(input).success).toBe(false);
  });
});
