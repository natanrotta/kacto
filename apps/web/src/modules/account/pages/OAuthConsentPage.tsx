import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { useLoadingPhase } from "@/design-system/motion";
import {
  Box,
  Button,
  Flex,
  Heading,
  Skeleton,
  Stack,
  Text,
  chakra,
} from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { AgentAvatar } from "@/entities/assignees/AgentAvatar";
import { Notice } from "@/design-system/feedback/Notice";
import { StatusBadge } from "@/design-system/data/StatusBadge";
import type { OAuthConsentAgent } from "@/modules/account/domain/entities/OAuth";

import { useOAuthConsentPageController } from "@/modules/account/hooks/useOAuthConsentPageController";
import { useConsentController } from "@/modules/account/hooks/useConsentController";
import type { ConsentProps } from "@/modules/account/hooks/useConsentController";

/** The refusals the API sends this screen in `?error=`. Any other value is
 *  shown as the generic one: the URL is a stranger's text. */
const KNOWN_ERRORS = [
  "OAUTH_CLIENT_INVALID",
  "OAUTH_REDIRECT_URI_INVALID",
  "OAUTH_REQUEST_INVALID",
] as const;

/**
 * The consent of an OAuth connection to the MCP server: who asks, where the
 * user goes back to, and which agent the connection is. It sits outside the
 * shell: the user comes from another application and returns to it.
 */
export function OAuthConsentPage() {
  const { t, params, refusal, previewQuery } = useOAuthConsentPageController();
  const phase = useLoadingPhase(refusal === null && previewQuery.isPending);

  return (
    <Flex
      minH="100vh"
      bg="bg.canvas"
      align="center"
      justify="center"
      px={4}
      py={8}
    >
      <Box
        as="main"
        data-cy="oauth-consent"
        w="full"
        maxW="md"
        bg="bg.surface"
        borderWidth="1px"
        borderColor="border.subtle"
        borderRadius="2xl"
        boxShadow="shadow.card"
        p={{ base: 6, md: 8 }}
      >
        {refusal !== null ? (
          <Refused
            reason={t(
              (KNOWN_ERRORS as readonly string[]).includes(refusal)
                ? `oauthConsent.refused.${refusal}`
                : "oauthConsent.refused.generic",
            )}
          />
        ) : phase !== "ready" ? (
          <DelayedSkeleton phase={phase}>
            <Stack gap={4} aria-busy="true" data-cy="oauth-consent-loading">
              <Skeleton h="14px" w="30%" borderRadius="md" />
              <Skeleton h="28px" w="80%" borderRadius="md" />
              <Skeleton h="64px" borderRadius="md" />
              <Skeleton h="48px" borderRadius="md" />
              <Skeleton h="40px" borderRadius="md" />
            </Stack>
          </DelayedSkeleton>
        ) : previewQuery.isError || !previewQuery.data ? (
          <Refused
            reason={
              previewQuery.error instanceof Error
                ? previewQuery.error.message
                : t("oauthConsent.refused.generic")
            }
          />
        ) : (
          <Consent preview={previewQuery.data} params={params} />
        )}
      </Box>
    </Flex>
  );
}

function Refused({ reason }: { reason: string }) {
  const { t } = useTranslation("settings");
  return (
    <Stack gap={4}>
      <Heading as="h1" textStyle="display" color="text.primary">
        {t("oauthConsent.refused.title")}
      </Heading>
      <Notice tone="error">{reason}</Notice>
      <Text fontSize="sm" color="text.secondary">
        {t("oauthConsent.refused.hint")}
      </Text>
    </Stack>
  );
}

function Consent(props: ConsentProps) {
  const {
    t,
    client,
    requestedAgentKey,
    lockedAgentId,
    isLocked,
    choices,
    setPicked,
    leftTo,
    badRedirect,
    chosen,
    canApprove,
    send,
    isBusy,
  } = useConsentController(props);

  return (
    <Stack gap={5}>
      <Stack gap={2}>
        <Text textStyle="label" color="text.brand">
          {t("common:platform.name")}
        </Text>
        <Heading as="h1" textStyle="display" color="text.primary">
          {t("oauthConsent.title", { name: client.name })}
        </Heading>
        <Text color="text.secondary" fontSize="md">
          {t("oauthConsent.subtitle")}
        </Text>
      </Stack>

      <Stack
        gap={2}
        bg="bg.sunken"
        borderRadius="md"
        p={3}
        data-cy="oauth-consent-client"
      >
        <Flex align="center" justify="space-between" gap={3}>
          <Text fontSize="sm" fontWeight="semibold" truncate>
            {client.name}
          </Text>
          <StatusBadge
            status="warning"
            label={t("oauthConsent.unverified")}
            hideDot
          />
        </Flex>
        <Text fontSize="sm" color="text.secondary">
          {t("oauthConsent.returnsTo")}{" "}
          <Text as="span" textStyle="mono" color="text.primary">
            {client.redirectHost}
          </Text>
        </Text>
        <Text fontSize="xs" color="text.muted">
          {t("oauthConsent.unverifiedHint")}
        </Text>
      </Stack>

      <Stack gap={2}>
        <Text textStyle="label" id="oauth-consent-agent">
          {t("oauthConsent.agent.label")}
        </Text>
        {isLocked && !lockedAgentId ? (
          <Notice tone="error">
            {t("oauthConsent.agent.missing", { key: requestedAgentKey })}
          </Notice>
        ) : choices.length === 0 ? (
          <Notice tone="warning">{t("oauthConsent.agent.none")}</Notice>
        ) : (
          <Stack
            role="radiogroup"
            aria-labelledby="oauth-consent-agent"
            gap={2}
          >
            {choices.map((agent) => (
              <AgentChoice
                key={agent.id}
                agent={agent}
                isChecked={chosen?.id === agent.id}
                isReadOnly={isLocked}
                onPick={setPicked}
              />
            ))}
          </Stack>
        )}
        <Text fontSize="xs" color="text.muted">
          {t(
            isLocked ? "oauthConsent.agent.locked" : "oauthConsent.agent.hint",
          )}
        </Text>
      </Stack>

      {badRedirect ? (
        <Notice tone="error">{t("oauthConsent.badRedirect")}</Notice>
      ) : null}

      <Flex gap={3} justify="flex-end" wrap="wrap">
        <Button
          variant="outline"
          onClick={() => send("deny")}
          loading={isBusy && leftTo === "deny"}
          disabled={isBusy}
        >
          {t("oauthConsent.deny")}
        </Button>
        <Button
          onClick={() => send("approve")}
          loading={isBusy && leftTo === "approve"}
          disabled={isBusy || !canApprove}
        >
          {t("oauthConsent.approve")}
        </Button>
      </Flex>
    </Stack>
  );
}

interface AgentChoiceProps {
  agent: OAuthConsentAgent;
  isChecked: boolean;
  /** The only possible agent: shown, not chosen. */
  isReadOnly: boolean;
  onPick: (id: string) => void;
}

function AgentChoice({
  agent,
  isChecked,
  isReadOnly,
  onPick,
}: AgentChoiceProps) {
  const { t } = useTranslation("settings");
  return (
    <chakra.button
      type="button"
      role="radio"
      aria-checked={isChecked}
      disabled={!agent.active}
      display="flex"
      alignItems="center"
      gap={3}
      w="full"
      textAlign="start"
      px={3}
      py={2.5}
      bg="bg.surface"
      borderWidth="1px"
      borderRadius="md"
      borderColor={isChecked ? "border.focus" : "border.default"}
      cursor={agent.active && !isReadOnly ? "pointer" : "default"}
      _disabled={{ opacity: 0.6, cursor: "not-allowed" }}
      _focusVisible={{ outline: "2px solid", outlineColor: "border.focus" }}
      onClick={() => {
        if (!isReadOnly) onPick(agent.id);
      }}
    >
      <AgentAvatar color={agent.color} size={28} />
      <Stack gap={0} flex="1" minW={0}>
        <Text fontSize="sm" fontWeight="semibold" truncate>
          {agent.name}
        </Text>
        <Text textStyle="mono" fontSize="xs" color="text.secondary" truncate>
          {agent.key}
        </Text>
      </Stack>
      {agent.active ? null : (
        <StatusBadge status="neutral" label={t("oauthConsent.agent.off")} />
      )}
    </chakra.button>
  );
}
