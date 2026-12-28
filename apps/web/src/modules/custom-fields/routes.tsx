import { lazyWithRetry } from "@/app/router/lazyWithRetry";
export const CustomFieldTemplatePage = lazyWithRetry(() =>
  import("./pages/CustomFieldTemplatePage").then((m) => ({
    default: m.CustomFieldTemplatePage,
  })),
);
