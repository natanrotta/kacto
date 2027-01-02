// Capture once before the router or telemetry sees the fragment. Never persist a credential.
const match = /^#invite=([\w-]{43})$/.exec(window.location.hash);
export let invitation = match?.[1];
function clearSecret() {
  window.history.replaceState(
    window.history.state,
    "",
    window.location.pathname + window.location.search,
  );
}
if (invitation) clearSecret();

let revision = 0;
let credential: string | undefined;
const listeners = new Set<() => void>();
export const calendarRevision = () => revision;
export function onCalendarLink(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
export function calendarToken() {
  return credential;
}
export function forgetCalendarLink(key: number) {
  if (revision === key) credential = undefined;
}
function captureCalendarLink() {
  if (window.location.pathname !== "/calendar/confirm") {
    credential = undefined;
    return;
  }
  if (!window.location.hash) return;
  credential = /^#([\w-]{43})$/.exec(window.location.hash)?.[1];
  clearSecret();
  revision++;
  listeners.forEach((notify) => notify());
}
captureCalendarLink();
// Also handle another invitation opened in the same document, before the router.
window.addEventListener("popstate", captureCalendarLink, true);
window.addEventListener("hashchange", captureCalendarLink, true);

export function dismissInvitation() {
  invitation = undefined;
}
