import { lazyWithRetry } from "@/app/router/lazyWithRetry";
export const ApiReferencePage = lazyWithRetry(() =>
  import("./pages/ApiReferencePage").then((m) => ({
    default: m.ApiReferencePage,
  })),
);
export const OAuthConsentPage = lazyWithRetry(() =>
  import("./pages/OAuthConsentPage").then((m) => ({
    default: m.OAuthConsentPage,
  })),
);
export const ApiPage = lazyWithRetry(() =>
  import("./pages/ApiPage").then((m) => ({ default: m.ApiPage })),
);
