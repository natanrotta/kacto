import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";
import { ErrorCodes } from "@pingo/shared-types";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { AppError } from "@/core/errors/AppError";
import { useAuth } from "@/modules/auth/context/useAuth";
import { getPostAuthDestination } from "@/modules/auth/utils/postAuthDestination";
import { useNotify } from "@/shared/hooks/useNotify";

/** Mirrors the backend resend cooldown (EMAIL_VERIFICATION_RESEND_COOLDOWN_SECONDS). */
const RESEND_COOLDOWN_SECONDS = 60;
export function useEmailVerificationPageController() {
  const { t } = useTranslation("auth");
  const navigate = useNavigate();
  const location = useLocation();
  const {
    sendVerificationPin,
    verifyEmailPin,
    discardEmailVerification,
    isSubmitting,
  } = useAuth();
  const { showError, showSuccess, showInfo } = useNotify();

  const email = (location.state as { email?: string } | null)?.email ?? "";

  const [pin, setPin] = useState("");
  const [cooldown, setCooldown] = useState(RESEND_COOLDOWN_SECONDS);
  const [isResending, setIsResending] = useState(false);
  // StrictMode runs effects twice in dev — guard the initial auto-send so we
  // don't trip the server-side cooldown on first paint.
  const hasSentRef = useRef(false);
  // PinInput's onComplete and the submit button can both fire handleVerify;
  // guard against a double submit while a verify is in flight.
  const isVerifyingRef = useRef(false);

  // Confirmed meanwhile (another tab, an old link): the scoped token is useless
  // now, and only a real sign-in opens the app.
  const leaveAlreadyVerified = useCallback(() => {
    discardEmailVerification();
    showInfo(t("verifyEmail.alreadyVerified"));
    navigate(ROUTE_PATHS.signIn, { replace: true });
  }, [discardEmailVerification, showInfo, t, navigate]);

  // Dispatch the first PIN once on mount.
  useEffect(() => {
    if (hasSentRef.current) return;
    hasSentRef.current = true;
    void sendVerificationPin().catch((error: unknown) => {
      const code = error instanceof AppError ? error.code : undefined;
      // On a page refresh the auto-send may hit the server-side cooldown — a
      // code is already in the inbox, so swallow that specific error instead
      // of showing a misleading "couldn't send" toast.
      if (code === ErrorCodes.AUTH_EMAIL_VERIFICATION_RATE_LIMITED) return;
      if (code === ErrorCodes.AUTH_EMAIL_ALREADY_VERIFIED) {
        leaveAlreadyVerified();
        return;
      }
      showError(error, t("verifyEmail.sendError"));
    });
  }, [sendVerificationPin, leaveAlreadyVerified, showError, t]);

  // Resend cooldown ticker.
  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setInterval(
      () => setCooldown((s) => (s <= 1 ? 0 : s - 1)),
      1000,
    );
    return () => clearInterval(id);
  }, [cooldown]);

  const handleVerify = useCallback(
    async (code: string) => {
      if (isVerifyingRef.current) return;
      isVerifyingRef.current = true;
      try {
        const session = await verifyEmailPin(code);
        navigate(getPostAuthDestination(session.user), { replace: true });
      } catch (error) {
        setPin("");
        showError(error, t("verifyEmail.verifyError"));
      } finally {
        isVerifyingRef.current = false;
      }
    },
    [verifyEmailPin, navigate, showError, t],
  );

  const handleResend = useCallback(async () => {
    if (cooldown > 0 || isResending) return;
    setIsResending(true);
    try {
      await sendVerificationPin();
      setCooldown(RESEND_COOLDOWN_SECONDS);
      showSuccess(t("verifyEmail.resendSuccess"));
    } catch (error) {
      if (
        error instanceof AppError &&
        error.code === ErrorCodes.AUTH_EMAIL_ALREADY_VERIFIED
      ) {
        leaveAlreadyVerified();
        return;
      }
      showError(error, t("verifyEmail.sendError"));
    } finally {
      setIsResending(false);
    }
  }, [
    cooldown,
    isResending,
    sendVerificationPin,
    leaveAlreadyVerified,
    showSuccess,
    showError,
    t,
  ]);
  return {
    t,
    discardEmailVerification,
    isSubmitting,
    email,
    pin,
    setPin,
    cooldown,
    isResending,
    handleVerify,
    handleResend,
  };
}
