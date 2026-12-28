import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";
import { useRefreshDeviceProfileMutation } from "@/modules/devices/application/mutations/useDevicesMutations";
import type { Device } from "@/modules/devices/domain/entities/Device";

export interface DeviceProfileRefreshButtonProps {
  device: Pick<Device, "id" | "profile">;
}
export function useDeviceProfileRefreshButtonController({
  device,
}: DeviceProfileRefreshButtonProps) {
  const { t } = useTranslation("devices");
  const { showSuccess } = useNotify();
  const refresh = useRefreshDeviceProfileMutation(device.id, true);
  const isRefreshing = refresh.isPending || device.profile.refreshing;
  return { t, showSuccess, refresh, isRefreshing };
}
