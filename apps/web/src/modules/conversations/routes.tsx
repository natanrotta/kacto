import { lazyWithRetry } from "@/app/router/lazyWithRetry";
export const InboxPage = lazyWithRetry(() =>
  import("./pages/InboxPage").then((m) => ({ default: m.InboxPage })),
);
