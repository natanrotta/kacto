import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";
import {
  useTestAccountWebhookMutation,
  useUpdateAccountWebhookMutation,
} from "@/modules/webhooks/application/mutations/useAccountWebhooksMutations";
import type { AccountWebhook } from "@/modules/webhooks/domain/entities/AccountWebhook";

export interface AccountWebhookRowProps {
  webhook: AccountWebhook;
  onEdit: (webhook: AccountWebhook) => void;
  onDelete: (webhook: AccountWebhook) => void;
  onShowFailed: (webhook: AccountWebhook) => void;
}
export function useAccountWebhookRowController({
  webhook,
  onEdit,
  onDelete,
  onShowFailed,
}: AccountWebhookRowProps) {
  const { t } = useTranslation("webhooks");
  const { showSuccess, showError } = useNotify();
  const update = useUpdateAccountWebhookMutation();
  const test = useTestAccountWebhookMutation();
  const { paused, pipelineIds, eventTypes, failed } = webhook;
  const address = webhook.url.replace(/^https:\/\//, "");

  const host = webhook.url ? new URL(webhook.url).host : t("row.configure");

  const setPaused = (isPaused: boolean) =>
    update.mutate(
      { id: webhook.id, input: { paused: isPaused } },
      {
        onSuccess: () =>
          showSuccess(t(isPaused ? "row.stopped" : "row.resumed")),
      },
    );

  const handleTest = () => {
    const [eventType] = eventTypes;
    if (!eventType) return;
    const event = t(`events.${eventType}`);
    test.mutate(
      { id: webhook.id, eventType },
      {
        onSuccess: ({ delivered, statusCode, error, latencyMs }) =>
          delivered
            ? showSuccess(
                t("test.delivered", {
                  event,
                  status: statusCode,
                  latency: latencyMs,
                }),
              )
            : showError(
                null,
                t("test.failed", {
                  event,
                  reason:
                    statusCode !== null
                      ? `HTTP ${statusCode}`
                      : t(`errors.${error ?? "http_error"}`),
                }),
              ),
      },
    );
  };
  return {
    webhook,
    onEdit,
    onDelete,
    onShowFailed,
    t,
    update,
    test,
    paused,
    pipelineIds,
    eventTypes,
    failed,
    address: address || host,
    host,
    setPaused,
    handleTest,
  };
}
