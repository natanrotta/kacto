import { lazyWithRetry } from "@/app/router/lazyWithRetry";
export const ContactsPage = lazyWithRetry(() =>
  import("./pages/ContactsPage").then((m) => ({ default: m.ContactsPage })),
);
