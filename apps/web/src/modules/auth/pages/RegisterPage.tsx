import { AuthSubmitButton } from "@/modules/auth/components/AuthSubmitButton";
import { Box, Icon, Input, Link, Stack, Text } from "@chakra-ui/react";
import { Field } from "@/design-system/primitives/field";
import { Controller } from "react-hook-form";

import { Link as RouterLink } from "react-router-dom";
import { FiArrowLeft } from "@/design-system/foundations/icons";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";

import { PasswordField } from "@/design-system/forms/PasswordField";
import { PasswordStrengthIndicator } from "@/modules/auth/components/PasswordStrengthIndicator";
import { GoogleSignInButton } from "@/modules/auth/components/GoogleSignInButton";
import { AuthSplitLayout } from "@/modules/auth/components/AuthSplitLayout";
import { AuthCard } from "@/modules/auth/components/AuthCard";
import { AuthDivider } from "@/modules/auth/components/AuthDivider";

import { useRegisterPageController } from "@/modules/auth/hooks/useRegisterPageController";

export function RegisterPage() {
  const {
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
  } = useRegisterPageController();

  return (
    <AuthSplitLayout>
      <AuthCard
        variant="split"
        title={t("register.title")}
        subtitle={t("register.subtitle")}
        enterFrom={fromSignIn ? "right" : undefined}
      >
        <GoogleSignInButton
          onSuccess={handleGoogleSuccess}
          onError={() => showError(undefined, t("register.googleError"))}
        />

        <AuthDivider label={t("register.or")} />

        <Stack asChild gap={4}>
          <form onSubmit={onSubmit} noValidate>
            <Field
              invalid={Boolean(errors.name)}
              label={t("register.nameLabel")}
              errorText={errors.name?.message}
            >
              {/* F-H6 exception: RHF register() needs a ref-spread input; FormField is controlled-only. */}
              <Input
                autoFocus
                placeholder={t("register.namePlaceholder")}
                autoComplete="name"
                {...register("name")}
              />
            </Field>

            <Field
              invalid={Boolean(errors.email)}
              label={t("register.emailLabel")}
              errorText={errors.email?.message}
            >
              {/* F-H6 exception: RHF register() needs a ref-spread input; FormField is controlled-only. */}
              <Input
                type="email"
                placeholder={t("register.emailPlaceholder")}
                autoComplete="email"
                {...register("email")}
              />
            </Field>

            <Box>
              <Controller
                control={control}
                name="password"
                render={({ field }) => (
                  <PasswordField
                    label={t("register.passwordLabel")}
                    value={field.value}
                    error={errors.password?.message}
                    onChange={field.onChange}
                    placeholder={t("register.passwordPlaceholder")}
                    autoComplete="new-password"
                  />
                )}
              />
              <PasswordStrengthIndicator password={password ?? ""} />
            </Box>

            <AuthSubmitButton
              loading={isSubmitting}
              loadingText={t("register.loading")}
            >
              {t("register.button")}
            </AuthSubmitButton>
          </form>
        </Stack>

        <Text color="text.secondary" fontSize="sm" mt={6} textAlign="center">
          {t("register.hasAccount")}{" "}
          <Link
            asChild
            color="text.brand"
            fontWeight="600"
            display="inline-flex"
            alignItems="center"
            gap={1}
          >
            <RouterLink to={ROUTE_PATHS.signIn} state={{ from: "register" }}>
              <Icon aria-hidden boxSize={3.5}>
                <FiArrowLeft />
              </Icon>
              {t("register.signIn")}
            </RouterLink>
          </Link>
        </Text>
      </AuthCard>
    </AuthSplitLayout>
  );
}
