import { useTranslation } from "react-i18next";
import { useNotify } from "@/shared/hooks/useNotify";
import { useTestWebhookMutation } from "@/modules/devices/application/mutations/useDevicesMutations";
import type { DeviceWebhookHook } from "@/modules/devices/domain/entities/Device";

export interface WebhookTestButtonProps {
  deviceId: string;
  hook: DeviceWebhookHook;
  /** The name of the event, as the screen shows it. */
  label: string;
  /** The field holds the saved https URL: the test goes to the saved one. */
  canTest: boolean;
}
export function useWebhookTestButtonController({
  deviceId,
  hook,
  label,
  canTest,
}: WebhookTestButtonProps) {
  const { t } = useTranslation("devices");
  const { showSuccess, showError } = useNotify();
  const test = useTestWebhookMutation(deviceId);

  const handleClick = () =>
    test.mutate(hook, {
      onSuccess: ({ delivered, statusCode, error, latencyMs }) =>
        delivered
          ? showSuccess(
              t("webhooks.test.delivered", {
                hook: label,
                status: statusCode,
                latency: latencyMs,
              }),
            )
          : showError(
              null,
              t(`webhooks.test.failed.${error ?? "http_error"}`, {
                hook: label,
                status: statusCode,
              }),
            ),
    });
  return { hook, label, canTest, t, test, handleClick };
}
