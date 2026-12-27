import { PNG } from "pngjs";
import {
  ACCOUNT_THEMES,
  BRAND_LOGO_SIZE,
  DEFAULT_BRANDING,
} from "@pingo/shared-types";
import { BrandingSchema } from "./branding.dto";

const png = (size: number) =>
  "data:image/png;base64," +
  PNG.sync
    .write(new PNG({ width: size, height: size, fill: true }))
    .toString("base64");

describe("BrandingSchema", () => {
  it.each(ACCOUNT_THEMES)("allows %s and trims the display name", (theme) => {
    const input = { ...DEFAULT_BRANDING, theme, displayName: "  Acme  " };
    expect(BrandingSchema.parse(input)).toEqual({
      ...input,
      displayName: "Acme",
    });
  });

  it("accepts a valid logo and rejects trailing data", () => {
    const logo = png(BRAND_LOGO_SIZE);
    expect(BrandingSchema.parse({ ...DEFAULT_BRANDING, logo }).logo).toBe(logo);
    const payload = Buffer.from(logo.split(",")[1]!, "base64");
    const extra = Buffer.concat([payload, Buffer.from("extra")]).toString(
      "base64",
    );
    expect(
      BrandingSchema.safeParse({
        ...DEFAULT_BRANDING,
        logo: "data:image/png;base64," + extra,
      }).success,
    ).toBe(false);
  });

  it.each([
    { theme: "unknown" },
    { accountId: "other" },
    { displayName: "   " },
    { displayName: "a".repeat(61) },
    { displayName: "one\ntwo" },
    { logo: "https://example.com/track.png" },
    { logo: "data:image/svg+xml;base64,AAA" },
    { logo: png(8) },
    { logo: png(BRAND_LOGO_SIZE).slice(0, 80) },
    { logo: "data:image/png;base64," + "a".repeat(60000) },
  ])("rejects invalid settings %#", (input) => {
    expect(
      BrandingSchema.safeParse({ ...DEFAULT_BRANDING, ...input }).success,
    ).toBe(false);
  });
});
