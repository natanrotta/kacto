import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { useLoadingPhase } from "@/design-system/motion";
import { SaveButton } from "@/design-system/actions/SaveButton";

import {
  Box,
  Button,
  chakra,
  Flex,
  SimpleGrid,
  Stack,
  Text,
} from "@chakra-ui/react";

import { FormField } from "@/design-system/forms/FormField";
import { FiMail } from "@/design-system/foundations/icons";
import { SectionCardSkeleton } from "@/design-system/feedback/SectionCardSkeleton";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { InfoRow } from "@/design-system/data/InfoRow";
import { Notice } from "@/design-system/feedback/Notice";
import { Panel } from "@/design-system/layout/Panel";
import { ProgressBar } from "@/design-system/feedback/ProgressBar";
import { StatusBadge } from "@/design-system/data/StatusBadge";

import { formatCreatedDate, formatDateTime } from "@/shared/utils/date/date";
import type { EmailConnection } from "@/modules/email-marketing/domain/entities/EmailMarketing";
import { EmailConnectionForm } from "@/modules/email-marketing/components/EmailConnectionForm";
import { EmailSenderForm } from "@/modules/email-marketing/components/EmailSenderForm";
import { EmailTrackingCard } from "@/modules/email-marketing/components/EmailTrackingCard";
import { EmailWebhookCard } from "@/modules/email-marketing/components/EmailWebhookCard";
import { formatRate } from "@/modules/email-marketing/utils/campaignMetrics";

import { maskedKey } from "@/modules/email-marketing/utils/connectionForm";
import { useEmailConnectionPanelController } from "@/modules/email-marketing/hooks/useEmailConnectionPanelController";
import { useConnectedPanelController } from "@/modules/email-marketing/hooks/useConnectedPanelController";
import { useQuotaTodayController } from "@/modules/email-marketing/hooks/useQuotaTodayController";
import { useDailyLimitFieldController } from "@/modules/email-marketing/hooks/useDailyLimitFieldController";

/** Conexão: the account's MillionSend key and sender. */
export function EmailConnectionPanel() {
  const { t, connection, isPending } = useEmailConnectionPanelController();
  const phase = useLoadingPhase(isPending, "primary");

  if (phase !== "ready")
    return (
      <DelayedSkeleton phase={phase}>
        <SectionCardSkeleton lines={5} />
      </DelayedSkeleton>
    );

  if (!connection) {
    return (
      <Panel
        title={t("connection.title")}
        description={t("connection.description")}
        icon={<FiMail />}
      >
        <Box px="5" py="5">
          <EmailConnectionForm />
        </Box>
      </Panel>
    );
  }
  return <ConnectedPanel connection={connection} />;
}

function ConnectedPanel(props: { connection: EmailConnection }) {
  const {
    connection,
    t,
    isReplacing,
    setIsReplacing,
    isConfirming,
    setIsConfirming,
    test,
    disconnect,
    isInvalid,
    isPaused,
    alert,
    handleTest,
  } = useConnectedPanelController(props);

  return (
    <Stack gap="4" data-cy="email-connection">
      <Panel
        title={t("connection.provider")}
        description={t("connection.connectedDescription")}
        icon={<FiMail />}
        actions={
          <Flex align="center" gap="2">
            <StatusBadge
              status={isInvalid ? "error" : isPaused ? "warning" : "success"}
              label={t(`connection.status.${connection.status}`)}
            />
            <Button
              size="sm"
              variant="outline"
              onClick={handleTest}
              loading={test.isPending}
              data-cy="email-test-connection"
            >
              {t("connection.test")}
            </Button>
          </Flex>
        }
      >
        <Flex direction="column" gap="4" px="5" py="5">
          {isInvalid && !isReplacing ? (
            <Notice
              tone="error"
              title={t("connection.invalidTitle")}
              action={
                <Button
                  size="xs"
                  variant="outline"
                  onClick={() => setIsReplacing(true)}
                >
                  {t("connection.replace")}
                </Button>
              }
            >
              {t("connection.invalidDescription")}
            </Notice>
          ) : null}

          {isPaused ? (
            <Notice tone="warning" title={t("connection.pausedTitle")}>
              {t("connection.pausedDescription", {
                reason: connection.pausedReason
                  ? t(`connection.pausedReasons.${connection.pausedReason}`, {
                      defaultValue: connection.pausedReason,
                    })
                  : "—",
              })}
            </Notice>
          ) : null}

          {alert && (alert.kind === "warning" || isPaused) ? (
            <Notice
              tone={alert.kind === "paused" ? "error" : "warning"}
              title={t(`connection.deliverability.${alert.kind}Title`)}
            >
              {t("connection.deliverability.description", {
                metric: t(`connection.deliverability.metrics.${alert.metric}`, {
                  defaultValue: alert.metric,
                }),
                rate: formatRate(alert.rate),
                limit: formatRate(alert.limit),
                date: formatDateTime(alert.at),
              })}
            </Notice>
          ) : null}

          {!isInvalid && !isReplacing && !connection.domainVerifiedAt ? (
            <Notice
              tone="warning"
              title={t("connection.domainUnverifiedTitle")}
            >
              {t("connection.domainUnverifiedDescription")}
            </Notice>
          ) : null}

          {isReplacing ? (
            <EmailConnectionForm
              current={connection}
              onCancel={() => setIsReplacing(false)}
              onSaved={() => setIsReplacing(false)}
            />
          ) : (
            <>
              <SimpleGrid columns={{ base: 1, md: 2 }} gap="3.5">
                <InfoRow
                  label={t("connection.apiKey")}
                  value={maskedKey(connection.apiKeyLast4)}
                  isMono
                  action={
                    <Button
                      size="2xs"
                      variant="ghost"
                      onClick={() => setIsReplacing(true)}
                      data-cy="email-replace-key"
                    >
                      {t("connection.replace")}
                    </Button>
                  }
                />
                <InfoRow
                  label={t("connection.domain")}
                  value={
                    connection.domainVerifiedAt
                      ? t("connection.domainVerified", {
                          domain: connection.domain,
                          date: formatCreatedDate(connection.domainVerifiedAt),
                        })
                      : t("connection.domainNotVerifiedValue", {
                          domain: connection.domain,
                        })
                  }
                  action={
                    <StatusBadge
                      status={
                        connection.domainVerifiedAt ? "success" : "warning"
                      }
                      label={
                        connection.domainVerifiedAt
                          ? t("connection.verified")
                          : t("connection.notVerified")
                      }
                    />
                  }
                />
              </SimpleGrid>
              <SimpleGrid columns={{ base: 1, md: 2 }} gap="3.5">
                <QuotaToday />
                <DailyLimitField
                  key={connection.dailyLimit}
                  connection={connection}
                />
              </SimpleGrid>
            </>
          )}
        </Flex>
      </Panel>

      {isReplacing ? null : (
        <>
          <EmailSenderForm key={connection.updatedAt} connection={connection} />
          <EmailWebhookCard webhook={connection.webhook} />
          <EmailTrackingCard />
        </>
      )}

      <Panel
        title={t("connection.dangerTitle")}
        borderColor="status.error.border"
        data-cy="email-danger-zone"
      >
        <Flex
          align="center"
          justify="space-between"
          gap="3"
          px="5"
          py="4"
          wrap="wrap"
        >
          <Text fontSize="sm" color="text.secondary" flex="1" minW="220px">
            {t("connection.dangerDescription")}
          </Text>
          <Button
            size="sm"
            variant="outline"
            colorPalette="red"
            onClick={() => setIsConfirming(true)}
            data-cy="email-disconnect"
          >
            {t("connection.disconnect")}
          </Button>
        </Flex>
      </Panel>
      <ConfirmDialog
        isOpen={isConfirming}
        onClose={() => setIsConfirming(false)}
        onConfirm={() =>
          disconnect.mutate(undefined, {
            onSettled: () => setIsConfirming(false),
          })
        }
        title={t("connection.disconnectTitle")}
        description={t("connection.disconnectDescription")}
        confirmLabel={t("connection.disconnectConfirm")}
        isLoading={disconnect.isPending}
        isDanger
      />
    </Stack>
  );
}

/** "Cota de hoje": what the campaigns sent in the UTC day, of the limit. */
function QuotaToday() {
  const { t, quota, sent, limit } = useQuotaTodayController();

  return (
    <Stack
      gap="2"
      px="3"
      py="2.5"
      bg="bg.sunken"
      borderWidth="1px"
      borderColor="border.subtle"
      borderRadius="lg"
      data-cy="email-connection-quota"
    >
      <Flex justify="space-between" gap="2">
        <Text fontSize="xs" color="text.muted">
          {t("quota.label")}
        </Text>
        <Text fontSize="xs" color="text.muted">
          {t("connection.quotaLeft", { count: quota?.remaining ?? 0 })}
        </Text>
      </Flex>
      <Text fontSize="sm" fontWeight="600" fontVariantNumeric="tabular-nums">
        {t("connection.quotaOf", { sent, limit })}
      </Text>
      <ProgressBar
        value={limit === 0 ? 1 : sent / limit}
        ariaLabel={t("quota.label")}
        tone="success"
      />
    </Stack>
  );
}

/** "Limite por dia": the sends a day Kacto CRM makes, 1 to the plan's quota. */
function DailyLimitField(props: { connection: EmailConnection }) {
  const {
    t,
    update,
    value,
    setValue,
    error,
    setError,
    max,
    isDirty,
    handleSubmit,
  } = useDailyLimitFieldController(props);

  return (
    <chakra.form
      onSubmit={handleSubmit}
      noValidate
      data-cy="email-daily-limit-form"
    >
      <Flex align="flex-end" gap="2">
        <Box flex="1">
          <FormField
            type="number"
            label={t("connection.dailyLimit")}
            value={value}
            onChange={(next) => {
              setValue(next);
              setError(undefined);
            }}
            error={error}
            helperText={t("connection.dailyLimitHelper", { max })}
            min={1}
            max={max}
            data-cy="email-daily-limit"
          />
        </Box>
        {isDirty ? (
          <SaveButton
            type="submit"
            mb="6"
            isSaving={update.isPending}
            isDirty={isDirty}
            data-cy="email-daily-limit-save"
          />
        ) : null}
      </Flex>
    </chakra.form>
  );
}
