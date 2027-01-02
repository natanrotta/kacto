export const STORAGE_KEYS = {
  language: "@kacto-web:language",
  /** Scoped `email:verify` token held during the (pre-session) signup flow.
   *  Kept in **sessionStorage** (survives a same-tab refresh of /verify-email,
   *  clears on tab close) and sent as a Bearer ONLY on /auth/email-verification/*
   *  requests — see httpClient. The real session never uses this; it lives in
   *  the httpOnly access cookie. */
  emailVerifyToken: "@kacto-web:email-verify-token",
  /** Obsolete key, removed at startup. */
  sandboxRecentRecipients: "@kacto-web:sandbox-recent-recipients",
  calendarView: "@kacto-web:calendar-view",
  /** Device list layout (`list` | `grouped` by type). A browser preference:
   *  it survives a sign-out. */
  devicesView: "@kacto-web:devices-view",
  /** The text size (`sm` | `md` | `lg`). A browser preference: it survives a
   *  sign-out. */
  textSize: "@kacto-web:text-size",
  /** The history sync widget is shrunk to its pill (`1`). Session-scoped. */
  historySyncMinimized: "@kacto-web:history-sync-minimized",
  /** The pipeline origin opened last, so `/pipeline` opens it again.
   *  Session-scoped. */
  lastPipeline: "@kacto-web:last-pipeline",
} as const;

/** Prefix shared by every key this app writes to web storage. */
export const STORAGE_KEY_PREFIX = "@kacto-web:";

/** Device preferences — they belong to the browser, not to the signed-in
 *  account, so they survive a sign-out. Everything else under the prefix is
 *  session-scoped and is wiped (see `clearSessionScopedStorage`). */
export const DEVICE_PREFERENCE_KEYS: readonly string[] = [
  STORAGE_KEYS.language,
  STORAGE_KEYS.devicesView,
  STORAGE_KEYS.calendarView,
  STORAGE_KEYS.textSize,
];
