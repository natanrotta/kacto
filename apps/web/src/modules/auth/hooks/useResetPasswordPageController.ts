import { useEffect, useState } from "react";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router-dom";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { useAuth } from "@/modules/auth/context/useAuth";
import { useNotify } from "@/shared/hooks/useNotify";

import {
  buildResetPasswordSchema,
  type ResetPasswordFormValues,
} from "@/modules/auth/domain/schemas";

export function useResetPasswordPageController() {
  const { t } = useTranslation("auth");
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { resetPassword } = useAuth();
  const { showError, showSuccess } = useNotify();

  // The e-mailed link is `/reset-password?token=…`.
  const [token] = useState(() => searchParams.get("token") ?? "");
  useEffect(() => {
    if (!searchParams.has("token")) return;
    const clean = new URLSearchParams(searchParams);
    clean.delete("token");
    setSearchParams(clean, { replace: true });
  }, [searchParams, setSearchParams]);

  const {
    control,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(buildResetPasswordSchema()),
    defaultValues: { password: "", confirm: "" },
    mode: "onSubmit",
  });

  const password = watch("password");

  const onSubmit = handleSubmit(async (values) => {
    try {
      await resetPassword({ token, password: values.password });
      showSuccess(t("resetPassword.success"));
      navigate(ROUTE_PATHS.signIn, { replace: true });
    } catch (error) {
      showError(error, t("resetPassword.failure"));
    }
  });
  return { t, token, control, errors, isSubmitting, password, onSubmit };
}
