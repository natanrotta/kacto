import { Box } from "@chakra-ui/react";

import { FiAlertTriangle } from "@/design-system/foundations/icons";
import { FailedDeliveryRow } from "@/entities/events/FailedDeliveryRow";
import { Panel } from "@/design-system/layout/Panel";

import { formatDateTime } from "@/shared/utils/date/date";
import { ToneTile } from "@/design-system/layout/ToneTile";

import { useFailedWebhooksPanelController } from "@/modules/devices/hooks/useFailedWebhooksPanelController";
import type { FailedWebhooksPanelProps } from "@/modules/devices/hooks/useFailedWebhooksPanelController";

/** The webhooks nobody received, to resend. Hidden while there are none. */
export function FailedWebhooksPanel(props: FailedWebhooksPanelProps) {
  const { t, showSuccess, deliveries, resend } =
    useFailedWebhooksPanelController(props);

  if (deliveries.length === 0) return null;

  return (
    <Panel
      icon={<ToneTile icon={FiAlertTriangle} tone="error" />}
      title={t("failedWebhooks.title")}
      description={t("failedWebhooks.description")}
    >
      <Box as="ul" listStyleType="none" data-cy="failed-webhooks">
        {deliveries.map((delivery) => (
          <FailedDeliveryRow
            key={delivery.id}
            px="4"
            title={t(`webhooks.${delivery.hook}`)}
            summary={`${t("failedWebhooks.summary", {
              date: formatDateTime(delivery.createdAt),
              attempts: delivery.attempts,
            })} ${
              delivery.lastStatusCode !== null
                ? `HTTP ${delivery.lastStatusCode}`
                : delivery.lastError
                  ? t(`failedWebhooks.errors.${delivery.lastError}`, {
                      defaultValue: delivery.lastError,
                    })
                  : ""
            }`}
            resendLabel={t("failedWebhooks.resend")}
            isResending={resend.isPending && resend.variables === delivery.id}
            isDisabled={resend.isPending}
            onResend={() =>
              resend.mutate(delivery.id, {
                onSuccess: () => showSuccess(t("failedWebhooks.resent")),
              })
            }
          />
        ))}
      </Box>
    </Panel>
  );
}
