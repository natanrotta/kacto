import { lazyWithRetry } from "@/app/router/lazyWithRetry";
export const DeviceSandbox = lazyWithRetry(() =>
  import("./components/DeviceSandbox").then((m) => ({
    default: m.DeviceSandbox,
  })),
);
