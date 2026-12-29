import {AuthSubmitButton} from "@/modules/auth/components/AuthSubmitButton";


import {type ReactNode} from "react";
import {Button,Flex,Icon,Input,Link,Stack,Text} from "@chakra-ui/react";
import {Field} from "@/design-system/primitives/field";
import {Controller} from "react-hook-form";


import {Link as RouterLink} from "react-router-dom";
import {FiArrowRight} from "@/design-system/foundations/icons";
import {ROUTE_PATHS} from "@/app/router/RoutePaths";





import {PasswordField} from "@/design-system/forms/PasswordField";
import {GoogleSignInButton} from "@/modules/auth/components/GoogleSignInButton";
import {AuthSplitLayout} from "@/modules/auth/components/AuthSplitLayout";
import {AuthCard} from "@/modules/auth/components/AuthCard";
import {AuthDivider} from "@/modules/auth/components/AuthDivider";


import {useSignInController} from "../hooks/useSignInController";
export function SignInPage({quickLogin}: {quickLogin?: ReactNode}) {
 const {t, fromRegister, handleGoogleSuccess, showError, onSubmit, errors, register, control, busy, isSubmitting, challenge, remaining, cooldown, verify, code, setCode, requestCode, setChallenge}=useSignInController();
 if(challenge){
    return (
      <AuthSplitLayout>
        <AuthCard
          variant="split"
          title={t("signIn.code")}
          subtitle={challenge.email}
        >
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
                  onChange={(e) =>
                    setCode(e.target.value.replace(/[^0-9]/g, ""))
                  }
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
        </AuthCard>
      </AuthSplitLayout>
    );
  }

  return (
    <AuthSplitLayout>
      <AuthCard
        variant="split"
        title={t("signIn.title")}
        subtitle={t("signIn.subtitle")}
        enterFrom={fromRegister ? "left" : undefined}
      >
        <GoogleSignInButton
          onSuccess={handleGoogleSuccess}
          onError={() => showError(undefined, t("signIn.googleInitError"))}
        />

        <AuthDivider label={t("signIn.or")} />

        <Stack asChild gap={4}>
          <form onSubmit={onSubmit} noValidate>
            <Field
              invalid={Boolean(errors.email)}
              label={t("signIn.emailLabel")}
              errorText={errors.email?.message}
            >
              {/* F-H6 exception: RHF register() needs a ref-spread input; FormField is controlled-only. */}
              <Input
                type="email"
                placeholder={t("signIn.emailPlaceholder")}
                autoComplete="email"
                {...register("email")}
              />
            </Field>

            <Controller
              control={control}
              name="password"
              render={({ field }) => (
                <PasswordField
                  label={t("signIn.passwordLabel")}
                  value={field.value}
                  error={errors.password?.message}
                  onChange={field.onChange}
                  placeholder={t("signIn.passwordPlaceholder")}
                  autoComplete="current-password"
                />
              )}
            />

            <Flex justify="flex-end" mt={-1}>
              <Link asChild color="text.brand" fontSize="sm" fontWeight="500">
                <RouterLink to={ROUTE_PATHS.forgotPassword}>
                  {t("signIn.forgotPassword")}
                </RouterLink>
              </Link>
            </Flex>

            <AuthSubmitButton
              loading={isSubmitting || busy}
              loadingText={t("signIn.loading")}
            >
              {t("signIn.button")}
            </AuthSubmitButton>
          </form>
        </Stack>

        <Text color="text.secondary" fontSize="sm" mt={6} textAlign="center">
          {t("signIn.noAccount")}{" "}
          <Link
            asChild
            color="text.brand"
            fontWeight="600"
            display="inline-flex"
            alignItems="center"
            gap={1}
          >
            <RouterLink to={ROUTE_PATHS.register} state={{ from: "signIn" }}>
              {t("signIn.createAccount")}
              <Icon aria-hidden boxSize={3.5}>
                <FiArrowRight />
              </Icon>
            </RouterLink>
          </Link>
        </Text>
      </AuthCard>

      {quickLogin}
    </AuthSplitLayout>
  );
}
