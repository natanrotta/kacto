import {
  type CountryCode,
  isSupportedCountry,
  parsePhoneNumberFromString,
} from "libphonenumber-js";
import { dialablePhone } from "@shared/util/phone-forms";

/** A phone in E.164, the only form one is stored and compared in. */
export interface Phone {
  /** `+5548991023381`. */
  e164: string;
  /** ISO 3166 region (`BR`); empty for a number of no single region. */
  country: string;
  /** The calling code, without the `+` (`55`). */
  callingCode: string;
  nationalNumber: string;
}

/** Most of the accounts are Brazilian: a number typed without `+` is read as
 *  one of Brazil. */
export const DEFAULT_PHONE_COUNTRY = "BR";

/** A phone typed in any mask, read in `country` unless it carries its own
 *  with a `+`. `null` when it is not a possible number. */
export const parsePhone = (
  number: string,
  country: string = DEFAULT_PHONE_COUNTRY,
): Phone | null => {
  const region = country.trim().toUpperCase();
  if (!isSupportedCountry(region)) return null;
  const typed = parsePhoneNumberFromString(
    number.trim(),
    region as CountryCode,
  );
  // The form that is dialed (a Brazilian mobile with its 9): one phone is
  // stored, and so compared, in one form.
  const parsed =
    typed &&
    parsePhoneNumberFromString(`+${dialablePhone(typed.number.slice(1))}`);
  if (!parsed?.isValid()) return null;
  return {
    e164: parsed.number,
    country: parsed.country ?? "",
    callingCode: parsed.countryCallingCode,
    nationalNumber: parsed.nationalNumber,
  };
};

/** A phone already stored: its region comes back from its digits. */
export const phoneFromE164 = (e164: string): Phone => {
  const parsed = parsePhoneNumberFromString(e164);
  return {
    e164,
    country: parsed?.country ?? "",
    callingCode: parsed?.countryCallingCode ?? "",
    nationalNumber: parsed?.nationalNumber ?? e164.replace(/\D/g, ""),
  };
};
