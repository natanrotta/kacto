import {
  knowledgeQueryProperty,
  knowledgeQuerySchema,
} from "./mcp-knowledge.dto";

describe("knowledgeQuerySchema", () => {
  it("trims the question and accepts the documented limits", () => {
    expect(knowledgeQueryProperty).toMatchObject({
      type: "string",
      minLength: 1,
      maxLength: 500,
    });
    for (const length of [1, 500]) {
      const query = "a".repeat(length);
      expect(knowledgeQuerySchema.parse("  " + query + "  ")).toBe(query);
    }
  });

  it.each(["", "  ", "a".repeat(501), "a\0b", 2, null])(
    "rejects invalid query %#",
    (query) => {
      expect(knowledgeQuerySchema.safeParse(query).success).toBe(false);
    },
  );
});
