import { lazyWithRetry } from "@/app/router/lazyWithRetry";
export const TemplatesPage = lazyWithRetry(() =>
  import("./pages/TemplatesPage").then((m) => ({ default: m.TemplatesPage })),
);
