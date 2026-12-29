import { Button, Flex, HStack, Link, Stack, Text } from "@chakra-ui/react";
import { PinInput } from "@/design-system/primitives/pin-input";

import { Link as RouterLink } from "react-router-dom";

import { ROUTE_PATHS } from "@/app/router/RoutePaths";

import { AuthCenteredLayout } from "@/modules/auth/components/AuthCenteredLayout";
import { AuthCard } from "@/modules/auth/components/AuthCard";
import { useEmailVerificationPageController } from "@/modules/auth/hooks/useEmailVerificationPageController";

const PIN_LENGTH = 6;

export function EmailVerificationPage() {
  const {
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
  } = useEmailVerificationPageController();

  return (
    <AuthCenteredLayout>
      <AuthCard
        variant="centered"
        title={t("verifyEmail.title")}
        subtitle={
          email
            ? t("verifyEmail.subtitleWithEmail", { email })
            : t("verifyEmail.subtitle")
        }
      >
        <Stack gap={6}>
          <HStack justify="center" gap={{ base: 2, md: 3 }}>
            {/* v3 models the code as a per-digit array while the page keeps a
              plain string. The array must always be `PIN_LENGTH` long — a short
              one (e.g. `"".split("")`) leaves the trailing slots `undefined`,
              which zag then stringifies into the value. `valueAsString` is
              zag's own projection back to a string. */}
            <PinInput
              otp
              type="numeric"
              count={PIN_LENGTH}
              value={Array.from({ length: PIN_LENGTH }, (_, i) => pin[i] ?? "")}
              onValueChange={({ valueAsString }) => setPin(valueAsString)}
              onValueComplete={({ valueAsString }) =>
                handleVerify(valueAsString)
              }
              disabled={isSubmitting}
              size="lg"
              autoFocus
            />
          </HStack>

          <Button
            size="lg"
            onClick={() => handleVerify(pin)}
            loading={isSubmitting}
            loadingText={t("verifyEmail.verifying")}
            disabled={pin.length !== PIN_LENGTH}
          >
            {t("verifyEmail.submit")}
          </Button>

          <Flex justify="center" align="center" gap={1.5}>
            <Text fontSize="sm" color="text.secondary">
              {t("verifyEmail.noCode")}
            </Text>
            <Button
              variant="plain"
              size="sm"
              onClick={handleResend}
              disabled={cooldown > 0 || isResending}
              loading={isResending}
              color="text.brand"
              fontWeight="600"
            >
              {cooldown > 0
                ? t("verifyEmail.resendIn", { seconds: cooldown })
                : t("verifyEmail.resend")}
            </Button>
          </Flex>

          <Text color="text.secondary" fontSize="sm" textAlign="center">
            <Link asChild color="text.brand" fontWeight="600">
              <RouterLink
                to={ROUTE_PATHS.register}
                onClick={discardEmailVerification}
              >
                {t("verifyEmail.backToRegister")}
              </RouterLink>
            </Link>
          </Text>
        </Stack>
      </AuthCard>
    </AuthCenteredLayout>
  );
}
