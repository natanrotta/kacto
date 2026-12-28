/** Paths consumed by fetch, images and EventSource share the same deployment base. */
export const API_BASE = (import.meta.env.VITE_API_URL || "/api").replace(
  /\/+$/,
  "",
);
export const apiUrl = (path: string) =>
  API_BASE + "/" + path.replace(/^\/+/, "");
export const resolveApiUrl = () =>
  new URL(API_BASE || "/", window.location.origin).href.replace(/\/$/, "");

export function verificationPath(path: string | undefined) {
  return (
    path === "/auth/email-verification/send" ||
    path === "/auth/email-verification/verify"
  );
}

export function retrySeconds(
  value: unknown,
  now = Date.now(),
): number | undefined {
  if (value == null) return;
  const raw = String(value).trim();
  if (/^\d+$/.test(raw)) {
    const seconds = Number(raw);
    return Number.isSafeInteger(seconds) ? seconds : undefined;
  }
  if (!raw.endsWith("GMT")) return;
  const end = Date.parse(raw);
  if (Number.isFinite(end)) return Math.max(0, Math.ceil((end - now) / 1000));
}
