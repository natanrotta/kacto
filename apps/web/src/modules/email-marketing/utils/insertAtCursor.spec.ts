import { describe, expect, it } from "vitest";
import { insertAtCursor } from "./insertAtCursor";

describe("insertAtCursor", () => {
  it("writes where the cursor is, in place of the selection", () => {
    const field = document.createElement("textarea");
    field.value = "Oi, fulano!";
    field.setSelectionRange(4, 10);
    expect(insertAtCursor(field, field.value, "Ana")).toBe("Oi, Ana!");
  });

  it("writes at the end without a field", () => {
    expect(insertAtCursor(null, "Oi, ", "Ana")).toBe("Oi, Ana");
  });
});
