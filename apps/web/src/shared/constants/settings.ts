export const SETTINGS_SECTIONS = [
  "profile",
  "preferences",
  "devices",
  "templates",
  "sectors",
  "quick-texts",
  "scheduled-messages",
  "custom-fields",
  "knowledge",
  "approvals",
  "team",
  "api",
  "webhooks",
  "trash",
] as const;
export type SettingsSectionKey = (typeof SETTINGS_SECTIONS)[number];
