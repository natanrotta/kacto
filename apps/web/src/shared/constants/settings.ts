export const SETTINGS_GROUPS = [
  {
    id: "account",
    values: ["profile", "preferences", "team", "custom-fields", "calendar"],
  },
  {
    id: "support",
    values: [
      "devices",
      "templates",
      "sectors",
      "quick-texts",
      "scheduled-messages",
    ],
  },
  { id: "integrations", values: ["api", "mcp", "webhooks"] },
  { id: "data", values: ["trash"] },
  { id: "ai", values: ["knowledge", "approvals"] },
] as const;

export type SettingsSectionKey =
  (typeof SETTINGS_GROUPS)[number]["values"][number];
export const SETTINGS_SECTIONS = SETTINGS_GROUPS.flatMap<SettingsSectionKey>(
  ({ values }) => values,
);
