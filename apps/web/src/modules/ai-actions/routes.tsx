import { lazyWithRetry } from "@/app/router/lazyWithRetry";
export const AiActionsPage = lazyWithRetry(() =>
  import("./pages/AiActionsPage").then((m) => ({ default: m.AiActionsPage })),
);
