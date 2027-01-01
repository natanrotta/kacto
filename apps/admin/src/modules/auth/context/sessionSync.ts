import type { AdminSessionDTO } from "@kacto/shared-types";
import { authRepository } from "@/modules/auth/infrastructure/authRepository";

/** Carries no data: a new value only tells the other tabs to look again. */
const SESSION_EVENT = "kacto-admin:session";

export function notifySessionChange(): void {
  localStorage.setItem(SESSION_EVENT, crypto.randomUUID());
}

/**
 * Restores the session from the cookie (`/admin/auth/me`), and reads it again
 * when another tab signs in or out. Returns the cleanup.
 */
export function observeSession(
  apply: (session: AdminSessionDTO | null) => void,
): () => void {
  // Only the answer to the latest probe counts: an older one may describe
  // the cookie of a session that another tab has since replaced.
  let probe = 0;
  const read = () => {
    const mine = ++probe;
    void authRepository
      .getMe()
      .catch(() => null)
      .then((session) => {
        if (mine === probe) apply(session);
      });
  };
  const sync = (event: StorageEvent) => {
    if (event.key !== SESSION_EVENT && event.key !== null) return;
    // Nothing of the previous session stays on screen while the cookie is read again.
    apply(null);
    read();
  };
  window.addEventListener("storage", sync);
  read();
  return () => {
    probe++;
    window.removeEventListener("storage", sync);
  };
}
