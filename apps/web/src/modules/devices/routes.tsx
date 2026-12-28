import { lazyWithRetry } from "@/app/router/lazyWithRetry";
export const DeviceDetailPage = lazyWithRetry(() =>
  import("./pages/DeviceDetailPage").then((m) => ({
    default: m.DeviceDetailPage,
  })),
);
export const DevicesListPage = lazyWithRetry(() =>
  import("./pages/DevicesListPage").then((m) => ({
    default: m.DevicesListPage,
  })),
);
