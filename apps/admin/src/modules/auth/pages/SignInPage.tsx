import { useState } from "react";
import {
  Box,
  Center,
  Flex,
  Heading,
  Skeleton,
  Stack,
  Text,
} from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { Navigate } from "react-router-dom";
import type { SupportChallengeDTO } from "@kacto/shared-types";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { AppError } from "@/core/errors/AppError";
import { ColorModeToggle } from "@/design-system/actions/ColorModeToggle";
import { FiLock, FiShield } from "@/design-system/foundations/icons";
import { BrandLogo } from "@/design-system/media/BrandMark";
import { GoogleSignInButton } from "@/modules/auth/components/GoogleSignInButton";
import { SupportPinForm } from "@/modules/auth/components/SupportPinForm";
import { useAuth } from "@/modules/auth/hooks/useAuth";

/** Sign-in of the internal panel: a Google account, then the e-mailed PIN. */
export function SignInPage() {
  const { t } = useTranslation("admin");
  const {
    user,
    isLoading,
    isSubmitting: verifying,
    requestPin,
    resendPin,
    verifyPin,
  } = useAuth();
  const [sending, setSending] = useState(false);
  const [resendUntil, setResendUntil] = useState(0);
  const [challenge, setChallenge] = useState<SupportChallengeDTO | null>(null);
  const [error, setError] = useState("");
  const isSubmitting = verifying || sending;

  if (user?.isSupport) return <Navigate to={ROUTE_PATHS.home} replace />;

  const signIn = async (credential: string) => {
    if (isSubmitting) return;
    setError("");
    setSending(true);
    try {
      const started = Date.now();
      const next = await requestPin(credential);
      // Resends are taken only while the Google step is recent.
      setResendUntil(started + next.expiresInSeconds * 1000);
      setChallenge(next);
    } catch (e) {
      const status = e instanceof AppError ? e.statusCode : 0;
      setError(
        t(
          status === 429
            ? "signIn.errors.wait"
            : status === 503
              ? "signIn.errors.mail"
              : status === 403
                ? "signIn.errors.denied"
                : "signIn.errors.generic",
        ),
      );
    } finally {
      setSending(false);
    }
  };

  return (
    <Flex direction="column" minH="100dvh" bg="bg.canvas">
      <Flex
        as="header"
        align="center"
        justify="space-between"
        px={{ base: 4, md: 8 }}
        py="4"
      >
        <BrandLogo width="120px" />
        <ColorModeToggle />
      </Flex>
      <Center as="main" flex="1" px="4" pb="12">
        <Stack
          w="full"
          maxW="400px"
          gap="6"
          p={{ base: 6, md: 8 }}
          bg="bg.surface"
          borderWidth="1px"
          borderColor="border.subtle"
          borderRadius="2xl"
          boxShadow="shadow.card"
        >
          <Stack gap="2">
            <Flex
              align="center"
              gap="2"
              color="text.brand"
              fontSize="xs"
              fontWeight="600"
            >
              <FiShield size={14} aria-hidden />
              <Text textTransform="uppercase" letterSpacing="0.12em">
                {t("brand")} · {t("internal")}
              </Text>
            </Flex>
            <Heading as="h1" size="xl">
              {challenge ? t("pin.title") : t("signIn.title")}
            </Heading>
            <Text color="text.secondary" fontSize="sm" lineHeight="tall">
              {challenge
                ? t("pin.hint", { email: challenge.maskedEmail })
                : t("signIn.hint")}
            </Text>
          </Stack>

          {isLoading ? (
            <Skeleton h="44px" borderRadius="10px" />
          ) : challenge ? (
            <SupportPinForm
              key={challenge.challengeId}
              challenge={challenge}
              resendUntil={resendUntil}
              verify={verifyPin}
              resend={resendPin}
              busy={verifying}
              onResent={setChallenge}
              onBack={() => {
                setChallenge(null);
                setError("");
              }}
            />
          ) : !import.meta.env.VITE_GOOGLE_CLIENT_ID ? (
            <Text role="alert" color="status.error.fg" fontSize="sm">
              {t("signIn.notConfigured")}
            </Text>
          ) : (
            <Box
              aria-busy={isSubmitting}
              pointerEvents={isSubmitting ? "none" : "auto"}
            >
              <GoogleSignInButton
                onSuccess={(credential) => void signIn(credential)}
                onError={() => setError(t("signIn.errors.google"))}
              />
            </Box>
          )}

          {sending && (
            <Text role="status" fontSize="sm" color="text.secondary">
              {t("signIn.checking")}
            </Text>
          )}
          {error && (
            <Text
              role="alert"
              p="3"
              fontSize="sm"
              bg="status.error.bg"
              color="status.error.fg"
              borderRadius="md"
            >
              {error}
            </Text>
          )}

          <Flex
            gap="2"
            align="center"
            pt="4"
            borderTopWidth="1px"
            borderColor="border.subtle"
            color="text.muted"
            fontSize="xs"
          >
            <FiLock size={14} aria-hidden />
            <Text>{t("signIn.expires")}</Text>
          </Flex>
        </Stack>
      </Center>
    </Flex>
  );
}
