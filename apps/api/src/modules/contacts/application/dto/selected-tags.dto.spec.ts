import { selectedTagsQuery } from "./selected-tags.dto";

describe("selectedTagsQuery", () => {
  const ids = Array.from({ length: 100 }, (_, i) =>
    String(i).padStart(64, "a"),
  ).join(",");

  it("accepts one to 100 comma-separated IDs of up to 64 characters", () => {
    expect(selectedTagsQuery.parse({ ids: "tag_1-a" })).toEqual({
      ids: "tag_1-a",
    });
    expect(selectedTagsQuery.parse({ ids })).toEqual({ ids });
  });

  it.each([
    {},
    { ids: ["a"] },
    { ids: "" },
    { ids: "a," },
    { ids: ",a" },
    { ids: "a,,b" },
    { ids: "a b" },
    { ids: "a".repeat(65) },
    { ids: Array(101).fill("a").join(",") },
    { ids, accountId: "foreign" },
  ])("rejects malformed IDs or scope overrides %#", (input) => {
    expect(selectedTagsQuery.safeParse(input).success).toBe(false);
  });
});
