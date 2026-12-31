import { isAllowedRecipient } from "./allowed-recipients";

describe("isAllowedRecipient", () => {
  it("an empty list allows anyone", () => {
    expect(isAllowedRecipient([], [null])).toBe(true);
  });

  it("matches any identity, and never a missing one", () => {
    const allowed = ["5511999990000", "ana@lid"];
    expect(isAllowedRecipient(allowed, ["x@lid", "5511999990000"])).toBe(true);
    expect(isAllowedRecipient(allowed, ["ana@lid", null])).toBe(true);
    expect(isAllowedRecipient(allowed, ["x@lid", null])).toBe(false);
    expect(isAllowedRecipient(allowed, [])).toBe(false);
  });

  it("matches a phone the channel gave in another form", () => {
    expect(isAllowedRecipient(["5548991023381"], ["554891023381"])).toBe(true);
    expect(isAllowedRecipient(["554891023381"], ["5548991023381"])).toBe(true);
  });
});
