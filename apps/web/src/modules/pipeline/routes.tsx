import { lazyWithRetry } from "@/app/router/lazyWithRetry";
export const PipelinePage = lazyWithRetry(() =>
  import("./pages/PipelinePage").then((m) => ({ default: m.PipelinePage })),
);
export { PipelineBoardSkeleton } from "./components/PipelineBoardSkeleton";
