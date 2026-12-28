import { AuthSubmitButton } from "@/modules/auth/components/AuthSubmitButton";

import { Button, Flex, Icon, Link, Stack, Text } from "@chakra-ui/react";
import { Controller } from "react-hook-form";

import { Link as RouterLink } from "react-router-dom";
import { FiCheckCircle } from "@/design-system/foundations/icons";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";

import { FormField } from "@/design-system/forms/FormField";
import { AuthCenteredLayout } from "@/modules/auth/components/AuthCenteredLayout";
import { AuthCard } from "@/modules/auth/components/AuthCard";

import { useForgotPasswordPageController } from "@/modules/auth/hooks/useForgotPasswordPageController";

export function ForgotPasswordPage() {
  const { t, sentTo, control, errors, isSubmitting, onSubmit } =
    useForgotPasswordPageController();

  return (
    <AuthCenteredLayout>
      <AuthCard
        variant="centered"
        title={t("forgotPassword.title")}
        subtitle={t("forgotPassword.subtitle")}
      >
        {sentTo ? (
          <Stack gap={5} align="stretch">
            <Flex
              align="center"
              gap={3}
              p={4}
              bg="bg.brand.subtle"
              color="text.brand"
              borderRadius="xl"
              borderWidth="1px"
              borderColor="border.subtle"
            >
              <Icon boxSize={5} flexShrink={0}>
                <FiCheckCircle />
              </Icon>
              <Text fontSize="sm" fontWeight="500">
                {t("forgotPassword.sentMessage", { email: sentTo })}
              </Text>
            </Flex>
            <Text fontSize="sm" color="text.secondary">
              {t("forgotPassword.sentHint")}
            </Text>
            <Button asChild variant="outline" size="lg">
              <RouterLink to={ROUTE_PATHS.signIn}>
                {t("forgotPassword.backToSignIn")}
              </RouterLink>
            </Button>
          </Stack>
        ) : (
          <Stack asChild gap={4}>
            <form onSubmit={onSubmit} noValidate>
              <Controller
                control={control}
                name="email"
                render={({ field }) => (
                  <FormField
                    label={t("forgotPassword.emailLabel")}
                    type="email"
                    autoComplete="email"
                    value={field.value}
                    error={errors.email?.message}
                    onChange={field.onChange}
                    onBlur={field.onBlur}
                    placeholder={t("forgotPassword.emailPlaceholder")}
                  />
                )}
              />
              <AuthSubmitButton
                loading={isSubmitting}
                loadingText={t("forgotPassword.submitting")}
              >
                {t("forgotPassword.submit")}
              </AuthSubmitButton>
              <Text color="text.secondary" fontSize="sm" textAlign="center">
                <Link asChild color="text.brand" fontWeight="600">
                  <RouterLink to={ROUTE_PATHS.signIn}>
                    {t("forgotPassword.backToSignIn")}
                  </RouterLink>
                </Link>
              </Text>
            </form>
          </Stack>
        )}
      </AuthCard>
    </AuthCenteredLayout>
  );
}
