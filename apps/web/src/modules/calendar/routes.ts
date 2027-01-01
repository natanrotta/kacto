import { lazyWithRetry } from "@/app/router/lazyWithRetry";
export const CalendarPage = lazyWithRetry(() =>
  import("./pages/CalendarPage").then((m) => ({ default: m.CalendarPage })),
);
export const CalendarEditor = lazyWithRetry(() =>
  import("./components/CalendarEditor").then((m) => ({
    default: m.CalendarEditor,
  })),
);
export const CalendarSettings = lazyWithRetry(() =>
  import("./pages/CalendarSettings").then((m) => ({
    default: m.CalendarSettings,
  })),
);
export const CalendarConfirmation = lazyWithRetry(() =>
  import("./pages/CalendarConfirmation").then((m) => ({
    default: m.CalendarConfirmation,
  })),
);
