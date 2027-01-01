import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { AdminSessionDTO } from "@kacto/shared-types";
import { AppError } from "@/core/errors/AppError";
import {
  endsSession,
  setAuthExpiredHandler,
  setSessionNonce,
} from "@/core/http/httpClient";
import { toaster } from "@/design-system/primitives/toaster";
import { authRepository } from "@/modules/auth/infrastructure/authRepository";
import { AuthContext } from "./authContextValue";
import { notifySessionChange, observeSession } from "./sessionSync";

/**
 * The support session. The token is an HttpOnly cookie; this holds the user
 * and the session nonce, in memory only. It ends at its absolute expiry, when
 * the API refuses it, or when another tab signs out.
 */
export function AuthProvider({ children }: PropsWithChildren) {
  const client = useQueryClient();
  const { t } = useTranslation("admin");
  const [session, setSession] = useState<AdminSessionDTO | null>(null);
  const [isLoading, setLoading] = useState(true);
  const [isSubmitting, setSubmitting] = useState(false);

  const change = useCallback(
    (next: AdminSessionDTO | null) => {
      setSessionNonce(next?.csrfToken ?? null);
      // Nothing read under one session is shown under another.
      client.clear();
      setSession(next);
    },
    [client],
  );

  const expire = useCallback(() => {
    change(null);
    toaster.create({
      id: "session-end",
      type: "info",
      title: t("session.ended"),
      description: t("session.endedHint"),
    });
  }, [change, t]);

  useEffect(() => {
    setAuthExpiredHandler(expire);
    return () => setAuthExpiredHandler(null);
  }, [expire]);

  useEffect(
    () =>
      observeSession((current) => {
        change(current);
        setLoading(false);
      }),
    [change],
  );

  useEffect(() => {
    if (!session) return;
    const remaining = () => Date.parse(session.expiresAt) - Date.now();
    // A sleeping tab can miss the timer: look again when it is back.
    const onFocus = () => {
      if (remaining() <= 0) expire();
    };
    const timer = window.setTimeout(expire, Math.max(0, remaining()));
    window.addEventListener("focus", onFocus);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", onFocus);
    };
  }, [session, expire]);

  const verifyPin = useCallback(
    async (challengeId: string, pin: string) => {
      setSubmitting(true);
      try {
        change(await authRepository.verifyPin(challengeId, pin));
        notifySessionChange();
      } finally {
        setSubmitting(false);
      }
    },
    [change],
  );

  const signOut = useCallback(async () => {
    setSubmitting(true);
    try {
      await authRepository.signOut();
      change(null);
      notifySessionChange();
    } catch (error) {
      // The API no longer knows this session: that is signed out too, and the
      // HTTP client has already said so.
      if (error instanceof AppError && endsSession(error)) {
        change(null);
        notifySessionChange();
        return;
      }
      toaster.create({
        type: "error",
        title: t("session.signOutFailed"),
        description: t("session.signOutFailedHint"),
      });
    } finally {
      setSubmitting(false);
    }
  }, [change, t]);

  const value = useMemo(
    () => ({
      user: session?.user ?? null,
      isLoading,
      isSubmitting,
      requestPin: authRepository.googleSignIn,
      resendPin: authRepository.resendPin,
      verifyPin,
      signOut,
    }),
    [session, isLoading, isSubmitting, verifyPin, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
