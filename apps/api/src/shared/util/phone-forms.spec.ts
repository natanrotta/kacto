import { dialablePhone, isSamePhone, phoneForms } from "./phone-forms";
import { PHONE_FORMS } from "@test/phone-forms.cases";

describe("phone forms", () => {
  it.each(PHONE_FORMS)("$digits is $forms", ({ digits, dialed, forms }) => {
    expect(dialablePhone(digits)).toBe(dialed);
    expect(phoneForms(digits)).toEqual(forms);
  });

  it("compares by the dialed form, and a missing phone is nobody's", () => {
    expect(isSamePhone("554891023381", "5548991023381")).toBe(true);
    expect(isSamePhone("551143215678", "5511943215678")).toBe(false);
    expect(isSamePhone(null, null)).toBe(false);
  });
});
