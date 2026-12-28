import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslation } from "react-i18next";
import { useLocation, useNavigate } from "react-router-dom";

import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { isRateLimitError } from "@/core/errors/AppError";
import { useAuth } from "@/modules/auth/context/useAuth";
import { getPostAuthDestination } from "@/modules/auth/utils/postAuthDestination";
import { useNotify } from "@/shared/hooks/useNotify";

import {
  buildRegisterSchema,
  type RegisterFormValues,
} from "@/modules/auth/domain/schemas";

export function useRegisterPageController() {
  const { t, i18n } = useTranslation("auth");
  const navigate = useNavigate();
  const location = useLocation();
  const { showError } = useNotify();
  const { signUp, signInWithGoogle, isSubmitting } = useAuth();

  // Slide in from the right when arriving from sign-in; fade up otherwise.
  const fromSignIn =
    (location.state as { from?: string } | null)?.from === "signIn";

  const {
    register,
    handleSubmit,
    control,
    watch,
    formState: { errors },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(buildRegisterSchema()),
    defaultValues: { name: "", email: "", password: "" },
    mode: "onSubmit",
  });

  const password = watch("password");

  const handleGoogleSuccess = async (credential: string) => {
    try {
      // Pass the current UI locale so the backend persists it on user.language
      // for new accounts (no-op on existing accounts — they keep their saved
      // preference).
      const session = await signInWithGoogle({
        credential,
        language: i18n.language,
      });
      navigate(getPostAuthDestination(session.user), { replace: true });
    } catch (error) {
      // Same limiter as sign-in: only a rate limit is worth detailing.
      showError(
        isRateLimitError(error) ? error : undefined,
        t("register.googleError"),
      );
    }
  };

  const onSubmit = handleSubmit(async (values) => {
    try {
      const result = await signUp({
        name: values.name,
        email: values.email,
        password: values.password,
        // The chosen locale reaches the backend with the very first request so
        // user.language is persisted from the start.
        language: i18n.language,
      });
      // Account created unverified — confirm the e-mail PIN. The email is
      // carried in route state for the copy.
      navigate(ROUTE_PATHS.verifyEmail, {
        replace: true,
        state: { email: result.email },
      });
    } catch (error) {
      showError(error, t("register.createError"));
    }
  });
  return {
    t,
    showError,
    isSubmitting,
    fromSignIn,
    register,
    control,
    errors,
    password,
    handleGoogleSuccess,
    onSubmit,
  };
}
