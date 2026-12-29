import { lazyWithRetry } from "@/app/router/lazyWithRetry";
export const ModulesPage = lazyWithRetry(() =>
  import("./index").then((m) => ({ default: m.ModulesPage })),
);
