import { z } from "zod";
import { PNG } from "pngjs";
import {
  ACCOUNT_THEMES,
  BRAND_LOGO_SIZE,
  BRAND_NAME_LIMIT,
} from "@pingo/shared-types";

const prefix = "data:image/png;base64,";

// Reject oversized and interlaced images before decoding. Store only the
// re-encoded pixels, never the original file, its metadata or an external URL.
const logo = z
  .string()
  .max(60000)
  .transform((value, ctx) => {
    if (value.startsWith(prefix)) {
      const bytes = Buffer.from(value.slice(prefix.length), "base64");
      if (
        bytes.length >= 33 &&
        bytes.readUInt32BE(8) === 13 &&
        bytes.toString("ascii", 12, 16) === "IHDR" &&
        bytes.readUInt32BE(16) === BRAND_LOGO_SIZE &&
        bytes.readUInt32BE(20) === BRAND_LOGO_SIZE &&
        bytes[24] === 8 &&
        bytes[28] === 0 &&
        bytes.indexOf("IHDR", 16) === -1
      ) {
        try {
          const image = PNG.sync.read(bytes);
          return prefix + PNG.sync.write(image).toString("base64");
        } catch {
          // Report malformed pixels like any other invalid field.
        }
      }
    }
    ctx.addIssue({ code: z.ZodIssueCode.custom });
    return z.NEVER;
  });

export const BrandingSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(1)
      .max(BRAND_NAME_LIMIT)
      .refine((name) => !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(name))
      .nullable(),
    theme: z.enum(ACCOUNT_THEMES),
    logo: logo.nullable(),
  })
  .strict();
