/** POST /api/public/site-leads. No account or session is required. */
export const SITE_LEAD_SOURCES = [
  "hero",
  "header",
  "mobile-bar",
  "cta",
] as const;
export type SiteLeadSource = (typeof SITE_LEAD_SOURCES)[number];
export const SITE_LEAD_LIMITS = {
  name: 100,
  email: 254,
  phone: 32,
  utm: 150,
} as const;
export const SITE_LEAD_UTM_KEYS = [
  "source",
  "medium",
  "campaign",
  "term",
  "content",
] as const;
export interface SiteLeadDTO {
  name: string;
  email: string;
  phone: string;
  source: SiteLeadSource;
  utm?: Partial<Record<(typeof SITE_LEAD_UTM_KEYS)[number], string>>;
  /** Honeypot. Never persisted. */
  website?: string;
}
