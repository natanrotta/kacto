import { describe, expect, it } from "vitest";
import { makeContact } from "@/test/factories";
import { contactDetailOf } from "./contactPicker";

describe("contactDetailOf", () => {
  it("distinguishes Instagram namesakes without requiring phone or email", () => {
    const contact = makeContact({
      name: "Lia",
      email: null,
      phone: null,
      instagramUsername: "lia.loja",
    });
    expect(contactDetailOf(contact)).toBe("@lia.loja");
    expect(contactDetailOf({ ...contact, instagramUsername: "@lia.sul" })).toBe(
      "@lia.sul",
    );
  });
});
