import { lazyWithRetry } from "@/app/router/lazyWithRetry";
export const MarketplacePage = lazyWithRetry(() =>
  import("./pages/MarketplacePage").then((m) => ({
    default: m.MarketplacePage,
  })),
);
export { CatalogSkeleton } from "./components/CatalogSkeleton";
