import { fieldBase } from "@kacto/theme";

// Match Geist's sm text without lowering the input size that prevents iOS zoom.
// Geist's x-height is 530/1000 em. At 13px it occupies 0.431 of a 16px field.
export const calendarFieldStyles = {
  "& button[role=combobox]": { fontSize: "sm" },
  "& input, & input::placeholder": {
    fontSize: fieldBase.fontSize,
    fontSizeAdjust: { base: "0.431", md: "none" },
  },
} as const;
