import { lazyWithRetry } from "@/app/router/lazyWithRetry";
export const InboxPage = lazyWithRetry(() =>
  import("./pages/InboxPage").then((m) => ({ default: m.InboxPage })),
);

export const QuickTextsPanel = lazyWithRetry(() =>
  import("./components/QuickTextsPanel").then((m) => ({
    default: m.QuickTextsPanel,
  })),
);
export const AccountScheduledPanel = lazyWithRetry(() =>
  import("./components/AccountScheduledPanel").then((m) => ({
    default: m.AccountScheduledPanel,
  })),
);

export const SectorsPanel = lazyWithRetry(() =>
  import("./components/SectorsPanel").then((m) => ({
    default: m.SectorsPanel,
  })),
);
