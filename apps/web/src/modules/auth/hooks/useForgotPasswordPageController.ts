import { useState } from "react";

import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useTranslation } from "react-i18next";

import { isRateLimitError } from "@/core/errors/AppError";
import { useAuth } from "@/modules/auth/context/useAuth";
import { useNotify } from "@/shared/hooks/useNotify";

import {
  buildForgotPasswordSchema,
  type ForgotPasswordFormValues,
} from "@/modules/auth/domain/schemas";

export function useForgotPasswordPageController() {
  const { t } = useTranslation("auth");
  const { requestPasswordReset } = useAuth();
  const { showError } = useNotify();

  // The address the reset link went to; set once the request succeeds.
  const [sentTo, setSentTo] = useState<string | null>(null);

  const {
    control,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(buildForgotPasswordSchema()),
    defaultValues: { email: "" },
    mode: "onSubmit",
  });

  const onSubmit = handleSubmit(async ({ email }) => {
    try {
      await requestPasswordReset({ email });
      setSentTo(email);
    } catch (error) {
      // Only a rate limit is worth detailing; anything else stays generic.
      showError(
        isRateLimitError(error) ? error : undefined,
        t("forgotPassword.requestError"),
      );
    }
  });
  return { t, sentTo, control, errors, isSubmitting, onSubmit };
}
