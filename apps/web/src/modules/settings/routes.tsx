import { lazyWithRetry } from "@/app/router/lazyWithRetry";
export const SettingsPage = lazyWithRetry(() =>
  import("./pages/SettingsPage").then((m) => ({ default: m.SettingsPage })),
);
