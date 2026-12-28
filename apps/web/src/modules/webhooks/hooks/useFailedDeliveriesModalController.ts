import { useState } from "react";

import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";

import { useFailedDeliveriesQuery } from "@/modules/webhooks/application/queries/useAccountWebhooks";
import { useResendFailedDeliveriesMutation } from "@/modules/webhooks/application/mutations/useAccountWebhooksMutations";
import type { AccountWebhook } from "@/modules/webhooks/domain/entities/AccountWebhook";

export interface FailedDeliveriesModalProps {
  webhook: AccountWebhook;
  onClose: () => void;
}
export function useFailedDeliveriesModalController({
  webhook,
  onClose,
}: FailedDeliveriesModalProps) {
  const { t } = useTranslation("webhooks");
  const { t: tc } = useTranslation("common");
  const { showSuccess } = useNotify();
  const query = useFailedDeliveriesQuery(webhook.id);
  const resend = useResendFailedDeliveriesMutation(webhook.id);
  const deliveries = query.data ?? [];
  const [preview, setPreview] = useState("");
  const version = JSON.stringify([
    webhook.url,
    webhook.failed,
    deliveries.map((item) => item.id),
  ]);
  const reviewing = version === preview;
  const isPaused = webhook.paused !== null;

  const handleResend = (deliveryId?: string) =>
    resend.mutate(deliveryId, {
      onSuccess: (count) => {
        setPreview("");
        showSuccess(t("failed.resent", { count }));
      },
    });
  return {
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
  };
}
