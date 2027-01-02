import { Box, Button, Input, Link, Stack, Text } from "@chakra-ui/react";
import { Link as RouterLink, useLocation } from "react-router-dom";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { AuthEntryField } from "../components/AuthEntryField";
import { AuthSubmitButton } from "../components/AuthSubmitButton";
import { GoogleSignInButton } from "../components/GoogleSignInButton";
import { AuthSplitLayout } from "../components/AuthSplitLayout";
import { AuthCard } from "../components/AuthCard";
import { AuthDivider } from "../components/AuthDivider";
import { useSignInController } from "../hooks/useSignInController";
import type { ReactNode } from "react";
import { Field } from "@/design-system/primitives/field";
import { Checkbox } from "@/design-system/primitives/checkbox";
import { PasswordStrengthIndicator } from "../components/PasswordStrengthIndicator";
import { useRegisterPageController } from "../hooks/useRegisterPageController";

const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();

export function AuthEntryPage({ quickLogin }: { quickLogin?: ReactNode }) {
  const { pathname, state } = useLocation();
  const creating = pathname === ROUTE_PATHS.register;
  const tab = creating ? "register" : "signIn";
  const login = useSignInController();
  const signup = useRegisterPageController();
  const { t, handleGoogleSuccess, showError } = creating ? signup : login;
  const challenge = !creating && login.challenge;
  return (
    <AuthSplitLayout>
      {challenge ? (
        <AuthCard
          variant="split"
          title={t("signIn.code")}
          subtitle={challenge.email}
        >
          <LoginCode {...login} />
        </AuthCard>
      ) : (
        <AuthCard
          variant="split"
          tab={tab}
          title={t(`${tab}.title`)}
          subtitle={t(`${tab}.subtitle`)}
        >
          {googleClientId && (
            <>
              <GoogleSignInButton
                clientId={googleClientId}
                mode={tab}
                onSuccess={handleGoogleSuccess}
                onError={() =>
                  showError(
                    undefined,
                    t(creating ? "register.googleError" : "signIn.googleInitError"),
                  )
                }
              />
              <AuthDivider label={t(`${tab}.or`)} />
            </>
          )}
          {creating ? <RegisterForm {...signup} /> : <SignInForm {...login} />}
          <Text
            color="text.secondary"
            fontSize="md"
            mt={5}
            textAlign="center"
          >
            {t(creating ? "register.hasAccount" : "signIn.noAccount")}{" "}
            <Link asChild color="text.link" fontWeight="600">
              <RouterLink
                to={creating ? ROUTE_PATHS.signIn : ROUTE_PATHS.register}
                state={state}
              >
                {t(creating ? "register.signIn" : "signIn.createAccount")}
              </RouterLink>
            </Link>
          </Text>
        </AuthCard>
      )}
      {!challenge && !creating && quickLogin}
    </AuthSplitLayout>
  );
}

function SignInForm({
  t,
  onSubmit,
  errors,
  register,
  remember,
  setRemember,
  busy,
  isSubmitting,
}: ReturnType<typeof useSignInController>) {
  return (
    <Stack asChild gap={4}>
      <form onSubmit={onSubmit} noValidate>
        <AuthEntryField
          type="email"
          autoComplete="email"
          label={t("signIn.emailLabel")}
          placeholder={t("signIn.emailPlaceholder")}
          error={errors.email?.message}
          {...register("email")}
        />
        <AuthEntryField
          type="password"
          autoComplete="current-password"
          label={t("signIn.passwordLabel")}
          placeholder={t("signIn.passwordPlaceholder")}
          error={errors.password?.message}
          {...register("password")}
          labelEnd={
            <Link
              asChild
              color="text.link"
              fontSize="xs"
              fontWeight="600"
            >
              <RouterLink to={ROUTE_PATHS.forgotPassword}>
                {t("signIn.forgotPassword")}
              </RouterLink>
            </Link>
          }
        />
        <Checkbox
          colorPalette="brand"
          checked={remember}
          onCheckedChange={({ checked }) => setRemember(checked === true)}
          size="sm"
          color="text.secondary"
          cursor="pointer"
        >
          <Text as="span" fontSize="md">
            {t("signIn.remember")}
          </Text>
        </Checkbox>
        <AuthSubmitButton
          entry
          loading={isSubmitting || busy}
          loadingText={t("signIn.loading")}
        >
          {t("signIn.button")}
        </AuthSubmitButton>
      </form>
    </Stack>
  );
}

function RegisterForm({
  t,
  onSubmit,
  errors,
  register,
  password,
  isSubmitting,
}: ReturnType<typeof useRegisterPageController>) {
  return (
    <Stack asChild gap={4}>
      <form onSubmit={onSubmit} noValidate>
        <AuthEntryField
          autoComplete="name"
          label={t("register.nameLabel")}
          placeholder={t("register.namePlaceholder")}
          error={errors.name?.message}
          {...register("name")}
        />
        <AuthEntryField
          type="email"
          autoComplete="email"
          label={t("register.emailLabel")}
          placeholder={t("register.emailPlaceholder")}
          error={errors.email?.message}
          {...register("email")}
        />
        <Box>
          <AuthEntryField
            type="password"
            autoComplete="new-password"
            label={t("register.passwordLabel")}
            placeholder={t("register.passwordPlaceholder")}
            error={errors.password?.message}
            {...register("password")}
          />
          <PasswordStrengthIndicator password={password ?? ""} />
        </Box>
        <AuthSubmitButton
          entry
          loading={isSubmitting}
          loadingText={t("register.loading")}
        >
          {t("register.button")}
        </AuthSubmitButton>
      </form>
    </Stack>
  );
}

function LoginCode({
  t,
  busy,
  isSubmitting,
  remaining,
  cooldown,
  verify,
  code,
  setCode,
  requestCode,
  setChallenge,
}: ReturnType<typeof useSignInController>) {
  return (
    <Stack asChild gap={4}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void verify();
        }}
      >
        <Field label={t("signIn.code")}>
          <Input
            autoFocus
            autoComplete="one-time-code"
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            required
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^0-9]/g, ""))}
          />
        </Field>
        <Text>{t("signIn.validity", { seconds: remaining })}</Text>
        <Button
          type="submit"
          disabled={!remaining || busy || code.length !== 6}
          loading={isSubmitting || busy}
        >
          {t("signIn.button")}
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={!!cooldown || busy || isSubmitting}
          onClick={() => void requestCode()}
        >
          {t("signIn.resend")}
          {cooldown ? " (" + cooldown + "s)" : ""}
        </Button>
        <Button
          type="button"
          variant="ghost"
          disabled={busy || isSubmitting}
          onClick={() => {
            setChallenge(undefined);
            setCode("");
          }}
        >
          {t("signIn.back")}
        </Button>
      </form>
    </Stack>
  );
}
