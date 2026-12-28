import { lazyWithRetry } from "@/app/router/lazyWithRetry";
export const StyleguidePage = import.meta.env.DEV
  ? lazyWithRetry(() =>
      import("@/modules/development/routes").then((m) => ({
        default: m.StyleguidePage,
      })),
    )
  : null;
export const StyleguideGallery = import.meta.env.DEV
  ? lazyWithRetry(() =>
      import("@/modules/development/routes").then((m) => ({
        default: m.StyleguideGallery,
      })),
    )
  : null;
// Local quick login. Vite replaces both values at build time, so a production
// build drops the import (and fails if it ever leaks: see vite.config.ts). The
// e2e server turns it off to keep the page identical to production.
export const DevQuickLogin =
  import.meta.env.MODE === "development" &&
  import.meta.env.VITE_DEV_QUICK_LOGIN !== "false"
    ? lazyWithRetry(() =>
        import("@/modules/development").then((m) => ({
          default: m.DevQuickLogin,
        })),
      )
    : null;
