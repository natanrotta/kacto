import {
  SITE_LEAD_LIMITS,
  SITE_LEAD_UTM_KEYS,
  type SiteLeadDTO,
} from "@kacto/shared-types";
import {
  parsePhoneNumberFromString,
  type CountryCode,
} from "libphonenumber-js/min";

export function readUtm(search: string): SiteLeadDTO["utm"] {
  const params = new URLSearchParams(search);
  const utm: NonNullable<SiteLeadDTO["utm"]> = {};
  for (const key of SITE_LEAD_UTM_KEYS) {
    const value = params
      .get("utm_" + key)
      ?.trim()
      .slice(0, SITE_LEAD_LIMITS.utm);
    if (value && !/\p{Cc}/u.test(value)) utm[key] = value;
  }
  return Object.keys(utm).length ? utm : undefined;
}

export function phoneNumber(value: string, country: CountryCode = "BR") {
  const phone = parsePhoneNumberFromString(value, {
    defaultCountry: country,
    extract: false,
  });
  return phone?.isValid() && !phone.ext ? phone.number : undefined;
}

export type Submission = "saved" | "failed" | "limited" | "invalid";

export async function joinWaitlist(payload: SiteLeadDTO): Promise<Submission> {
  const api = (import.meta.env.VITE_API_URL || "/api").replace(/\/+$/, "");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const response = await fetch(api + "/public/site-leads", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "omit",
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (response.status === 429) return "limited";
    if (response.status === 422) return "invalid";
    if (!response.ok) return "failed";
    const result = await response.json();
    return result?.ok === true && result.data === null ? "saved" : "failed";
  } catch {
    return "failed";
  } finally {
    clearTimeout(timer);
  }
}
