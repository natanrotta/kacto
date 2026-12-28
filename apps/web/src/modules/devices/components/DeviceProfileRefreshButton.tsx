import { Button, Icon } from "@chakra-ui/react";

import { FiRefreshCw } from "@/design-system/foundations/icons";

import { useDeviceProfileRefreshButtonController } from "@/modules/devices/hooks/useDeviceProfileRefreshButtonController";
import type { DeviceProfileRefreshButtonProps } from "@/modules/devices/hooks/useDeviceProfileRefreshButtonController";

/** "Atualizar dados do dispositivo", on every type: reads the device's own
 *  name, about and photo again, in the background. It spins until the new
 *  profile arrives. */
export function DeviceProfileRefreshButton(
  props: DeviceProfileRefreshButtonProps,
) {
  const { t, showSuccess, refresh, isRefreshing } =
    useDeviceProfileRefreshButtonController(props);

  return (
    <Button
      size="sm"
      variant="outline"
      loading={isRefreshing}
      loadingText={t("detail.profile.refreshing")}
      onClick={() =>
        refresh.mutate(undefined, {
          onSuccess: () => showSuccess(t("detail.profile.refreshStarted")),
        })
      }
      data-cy="device-profile-refresh"
    >
      <Icon>
        <FiRefreshCw />
      </Icon>
      {t("detail.profile.refresh")}
    </Button>
  );
}
