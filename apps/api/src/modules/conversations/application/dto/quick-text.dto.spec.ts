import { QuickTextSchema } from "./quick-text.dto";
const input = { title: "Olá", shortcut: "saudação", body: "Bom dia!" };
describe("QuickTextSchema", () => {
  it("accepts accents, trims text and rejects invalid shortcuts or extra fields", () => {
    expect(QuickTextSchema.parse({ ...input, body: "  Bom dia! " })).toEqual(
      input,
    );
    for (const shortcut of ["", "/ola", "oi ali", "x".repeat(41)]) {
      expect(QuickTextSchema.safeParse({ ...input, shortcut }).success).toBe(
        false,
      );
    }
    expect(
      QuickTextSchema.safeParse({ ...input, accountId: "other" }).success,
    ).toBe(false);
    expect(QuickTextSchema.safeParse({ ...input, body: "  " }).success).toBe(
      false,
    );
  });
});
