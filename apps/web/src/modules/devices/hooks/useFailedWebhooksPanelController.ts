import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";

import { useWebhookDeliveriesQuery } from "@/modules/devices/application/queries/useDevices";
import { useResendWebhookDeliveryMutation } from "@/modules/devices/application/mutations/useDevicesMutations";

export interface FailedWebhooksPanelProps {
  deviceId: string;
}
export function useFailedWebhooksPanelController({
  deviceId,
}: FailedWebhooksPanelProps) {
  const { t } = useTranslation("devices");
  const { showSuccess } = useNotify();
  const { data: deliveries = [] } = useWebhookDeliveriesQuery(deviceId);
  const resend = useResendWebhookDeliveryMutation(deviceId);
  return { t, showSuccess, deliveries, resend };
}
