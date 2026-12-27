import { chunkText } from "./chunk-text";

it("respects paragraph boundaries and preserves the overlap", () => {
  const before = "a".repeat(2000);
  const after = "b".repeat(900);
  expect(chunkText(before + "\n\n" + after)).toEqual([
    before,
    "a".repeat(348) + "\n\n" + after,
  ]);
});
it("splits long unbroken strings without corrupting Unicode", () => {
  const [first, second] = chunkText("🍀".repeat(3000));
  expect(first).toBe("🍀".repeat(2800));
  expect(second).toBe("🍀".repeat(550));
});
