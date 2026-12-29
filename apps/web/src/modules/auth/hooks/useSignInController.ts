import type { LoginChallengeDTO } from "@kacto/shared-types";
import { repositories } from "@/core/di/repositories";
import { useRef, useState, useEffect } from "react";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";

import { isRateLimitError } from "@/core/errors/AppError";
import { useAuth } from "@/modules/auth/context/useAuth";
import { resolveSignInRedirect } from "@/modules/auth/utils/postAuthDestination";
import { useNotify } from "@/shared/hooks/useNotify";

import {
  buildSignInSchema,
  type SignInFormValues,
} from "@/modules/auth/domain/schemas";

export function useSignInController() {
  const lock = useRef(false);
  const { t, i18n } = useTranslation("auth");
  const navigate = useNavigate();
  const location = useLocation();
  const { showError } = useNotify();
  const { signIn, signInWithGoogle, isSubmitting } = useAuth();

  // Slide in from the left when arriving from register; fade up otherwise.
  const fromRegister =
    (location.state as { from?: string } | null)?.from === "register";

  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<SignInFormValues>({
    resolver: zodResolver(buildSignInSchema()),
    defaultValues: { email: "", password: "" },
    mode: "onSubmit",
  });

  const handleGoogleSuccess = async (credential: string) => {
    try {
      // Forward UI locale so brand-new accounts reaching here via Google
      // get user.language seeded correctly. Existing accounts ignore it.
      const session = await signInWithGoogle({
        credential,
        language: i18n.language,
      });
      navigate(resolveSignInRedirect(location.state, session.user), {
        replace: true,
      });
    } catch (error) {
      showError(
        isRateLimitError(error) ? error : undefined,
        t("signIn.googleError"),
      );
    }
  };

  const [challenge, setChallenge] = useState<LoginChallengeDTO>();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  const [resendAt, setResendAt] = useState(0);
  useEffect(() => {
    if (!challenge) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [challenge]);
  async function requestCode(values?: SignInFormValues) {
    if (lock.current || busy || (!values && Date.now() < resendAt)) return;
    lock.current = true;
    setBusy(true);
    try {
      const next = values
        ? await repositories.auth.beginLogin(values)
        : challenge &&
          (await repositories.auth.resendLogin(challenge.challengeId));
      setCode("");
      setNow(Date.now());
      setResendAt(Date.now() + 60000);
      setChallenge(next);
    } catch (error) {
      showError(
        isRateLimitError(error) ? error : undefined,
        t("signIn.authError"),
      );
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  const onSubmit = handleSubmit(requestCode);
  const remaining = challenge
    ? Math.max(0, Math.ceil((Date.parse(challenge.expiresAt) - now) / 1000))
    : 0;
  const cooldown = Math.max(0, Math.ceil((resendAt - now) / 1000));
  const verify = async () => {
    if (
      !challenge ||
      lock.current ||
      isSubmitting ||
      !remaining ||
      code.length !== 6
    )
      return;
    lock.current = true;
    try {
      const session = await signIn({
        challengeId: challenge.challengeId,
        code,
      });
      navigate(resolveSignInRedirect(location.state, session.user), {
        replace: true,
      });
    } catch (error) {
      // Credential failures stay generic; a rate limit tells the user to wait.
      showError(
        isRateLimitError(error) ? error : undefined,
        t("signIn.invalidCode"),
      );
    } finally {
      lock.current = false;
    }
  };
  return {
    t,
    fromRegister,
    handleGoogleSuccess,
    showError,
    onSubmit,
    errors,
    register,
    control,
    busy,
    isSubmitting,
    challenge,
    remaining,
    cooldown,
    verify,
    code,
    setCode,
    requestCode,
    setChallenge,
  };
}
