import { lazyWithRetry } from "@/app/router/lazyWithRetry";
export const EmailMarketingPage = lazyWithRetry(() =>
  import("./pages/EmailMarketingPage").then((m) => ({
    default: m.EmailMarketingPage,
  })),
);
