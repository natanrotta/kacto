import { AuthSubmitButton } from "@/modules/auth/components/AuthSubmitButton";
import { Button, Link, Stack, Text } from "@chakra-ui/react";
import { Controller } from "react-hook-form";

import { Link as RouterLink } from "react-router-dom";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";

import { PasswordField } from "@/design-system/forms/PasswordField";
import { PasswordStrengthIndicator } from "@/modules/auth/components/PasswordStrengthIndicator";
import { AuthCenteredLayout } from "@/modules/auth/components/AuthCenteredLayout";
import { AuthCard } from "@/modules/auth/components/AuthCard";

import { useResetPasswordPageController } from "@/modules/auth/hooks/useResetPasswordPageController";

export function ResetPasswordPage() {
  const { t, token, control, errors, isSubmitting, password, onSubmit } =
    useResetPasswordPageController();

  return (
    <AuthCenteredLayout>
      <AuthCard
        variant="centered"
        title={t("resetPassword.title")}
        subtitle={t("resetPassword.subtitle")}
      >
        {token ? (
          <Stack asChild gap={4}>
            <form onSubmit={onSubmit} noValidate>
              <Controller
                control={control}
                name="password"
                render={({ field }) => (
                  <PasswordField
                    label={t("resetPassword.passwordLabel")}
                    value={field.value}
                    error={errors.password?.message}
                    onChange={field.onChange}
                    placeholder={t("resetPassword.passwordPlaceholder")}
                    autoComplete="new-password"
                  />
                )}
              />
              <PasswordStrengthIndicator password={password} />
              <Controller
                control={control}
                name="confirm"
                render={({ field }) => (
                  <PasswordField
                    label={t("resetPassword.confirmLabel")}
                    value={field.value}
                    error={errors.confirm?.message}
                    onChange={field.onChange}
                    placeholder={t("resetPassword.confirmPlaceholder")}
                    autoComplete="new-password"
                  />
                )}
              />
              <AuthSubmitButton
                loading={isSubmitting}
                loadingText={t("resetPassword.submitting")}
              >
                {t("resetPassword.submit")}
              </AuthSubmitButton>
              <Text color="text.secondary" fontSize="sm" textAlign="center">
                <Link asChild color="text.brand" fontWeight="600">
                  <RouterLink to={ROUTE_PATHS.signIn}>
                    {t("resetPassword.backToSignIn")}
                  </RouterLink>
                </Link>
              </Text>
            </form>
          </Stack>
        ) : (
          <Stack gap={4}>
            <Text color="text.secondary" fontSize="sm">
              {t("resetPassword.missingToken")}
            </Text>
            <Button asChild size="lg">
              <RouterLink to={ROUTE_PATHS.forgotPassword}>
                {t("resetPassword.requestNew")}
              </RouterLink>
            </Button>
          </Stack>
        )}
      </AuthCard>
    </AuthCenteredLayout>
  );
}
