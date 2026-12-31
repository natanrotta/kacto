import { z } from "zod";
import { parsePhoneNumberFromString } from "libphonenumber-js/min";
import {
  SITE_LEAD_LIMITS as limits,
  SITE_LEAD_SOURCES,
  SITE_LEAD_UTM_KEYS,
  type SiteLeadDTO,
} from "@kacto/shared-types";

const field = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .regex(/^[^\p{Cc}]+$/u);

export const SiteLeadDTOSchema = z
  .object({
    name: field(limits.name).min(2),
    email: field(limits.email).toLowerCase().email(),
    phone: field(limits.phone).transform((value, ctx) => {
      const phone = parsePhoneNumberFromString(value, {
        defaultCountry: "BR",
        extract: false,
      });
      if (!phone?.isValid() || phone.ext) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Invalid phone" });
        return z.NEVER;
      }
      return phone.number;
    }),
    source: z.enum(SITE_LEAD_SOURCES),
    utm: z.record(z.enum(SITE_LEAD_UTM_KEYS), field(limits.utm)).optional(),
    website: z.string().trim().max(512).optional(),
  })
  .strict() satisfies z.ZodType<SiteLeadDTO>;
