export const SETTINGS_SECTIONS = [
  "profile",
  "preferences",
  "account",
  "devices",
  "templates",
  "custom-fields",
  "knowledge",
  "approvals",
  "team",
  "api",
  "webhooks",
] as const;
export type SettingsSectionKey = (typeof SETTINGS_SECTIONS)[number];
