import { lazyWithRetry } from "@/app/router/lazyWithRetry";
export const HomePage = lazyWithRetry(() =>
  import("./pages/HomePage").then((m) => ({ default: m.HomePage })),
);
export { HomeSkeleton } from "./components/HomeSkeleton";
