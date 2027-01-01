import { useLoadingPhase } from "@/design-system/motion";
import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { Box, Skeleton, Stack } from "@chakra-ui/react";

import { AppModal } from "@/design-system/overlays/AppModal";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { FailedDeliveryRow } from "@/entities/events/FailedDeliveryRow";
import { Notice } from "@/design-system/feedback/Notice";
import { FiCheck } from "@/design-system/foundations/icons";

import { formatDateTime } from "@/shared/utils/date/date";

import { useFailedDeliveriesModalController } from "@/modules/webhooks/hooks/useFailedDeliveriesModalController";
import type { FailedDeliveriesModalProps } from "@/modules/webhooks/hooks/useFailedDeliveriesModalController";

/** What a webhook never took, to send again: one, or all of them. A paused
 *  one sends nothing until it is started again. */
export function FailedDeliveriesModal(props: FailedDeliveriesModalProps) {
  const {
    webhook,
    onClose,
    t,
    tc,
    query,
    resend,
    deliveries,
    setPreview,
    version,
    reviewing,
    isPaused,
    handleResend,
  } = useFailedDeliveriesModalController(props);
  const phase = useLoadingPhase(query.isPending);

  return (
    <AppModal
      isOpen
      onClose={onClose}
      title={t("failed.title")}
      description={t("failed.description")}
      cancelActionLabel={tc("actions.close")}
      primaryActionLabel={
        phase === "ready" && deliveries.length > 0
          ? t(reviewing ? "failed.confirmAll" : "failed.all")
          : undefined
      }
      onPrimaryAction={() => (reviewing ? handleResend() : setPreview(version))}
      isPrimaryLoading={resend.isPending && resend.variables === undefined}
      isPrimaryDisabled={isPaused || resend.isPending}
      scrollBehavior="inside"
    >
      <Stack gap="4">
        {reviewing ? (
          <Notice>
            {t("failed.preview", {
              count: webhook.failed,
              host: new URL(webhook.url).host,
              shown: deliveries.length,
            })}
          </Notice>
        ) : null}
        {isPaused ? <Notice>{t("failed.paused")}</Notice> : null}
        {phase !== "ready" ? (
          <DelayedSkeleton phase={phase}>
            <Stack gap="3" aria-hidden>
              <Skeleton h="12" />
              <Skeleton h="12" />
            </Stack>
          </DelayedSkeleton>
        ) : query.isError ? (
          <Notice tone="error">{t("failed.error")}</Notice>
        ) : deliveries.length === 0 ? (
          <EmptyState
            size="sm"
            icon={FiCheck}
            title={t("failed.empty.title")}
            description={t("failed.empty.description")}
          />
        ) : (
          <Box as="ul" listStyleType="none" data-cy="failed-deliveries">
            {deliveries.map((delivery) => (
              <FailedDeliveryRow
                key={delivery.id}
                title={t(`events.${delivery.eventType}`, {
                  defaultValue: delivery.eventType,
                })}
                summary={`${t("failed.summary", {
                  date: formatDateTime(delivery.createdAt),
                  count: delivery.attempts,
                })} · ${
                  delivery.lastStatusCode !== null
                    ? `HTTP ${delivery.lastStatusCode}`
                    : t(`errors.${delivery.lastError}`, {
                        defaultValue: t("errors.http_error"),
                      })
                }`}
                resendLabel={t("failed.resend")}
                isResending={
                  resend.isPending && resend.variables === delivery.id
                }
                isDisabled={isPaused || resend.isPending}
                onResend={() => handleResend(delivery.id)}
              />
            ))}
          </Box>
        )}
      </Stack>
    </AppModal>
  );
}
