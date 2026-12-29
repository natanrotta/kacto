import { z } from "zod";

const isTimeZone = (value: string): boolean => {
  try {
    if (/^[+-]/.test(value)) return false;
    new Intl.DateTimeFormat("en", { timeZone: value });
    return true;
  } catch {
    return false;
  }
};

/** An IANA name, as Postgres and `Intl` know it. */
export const timeZone = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .refine(isTimeZone, "Not an IANA time zone (for example America/Sao_Paulo)");
