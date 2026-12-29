import { expect, it, vi } from "vitest";
import { ListSelectedTagsUseCase } from "./list-selected-tags.use-case";
it("scopes selected-tags to the active account and returns only requested fields", async () => {
  const selectedTags = vi.fn().mockResolvedValue([{ id: "a" }]);
  const result = await new ListSelectedTagsUseCase({ selectedTags }).execute(
    "account",
    "a,a,b",
  );
  expect(selectedTags).toHaveBeenCalledWith("account", ["a", "b"]);
  expect(result).toEqual([{ id: "a" }]);
});
