import { useCallback } from "react";

import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";

import { useConfirm } from "@/shared/hooks/useConfirm";
import { useNotify } from "@/shared/hooks/useNotify";
import { useDeleteDeviceMutation } from "@/modules/devices/application/mutations/useDevicesMutations";
import type { Device } from "@/modules/devices/domain/entities/Device";

export interface DeleteDeviceButtonProps {
  device: Pick<Device, "id" | "type" | "name">;
}
export function useDeleteDeviceButtonController({
  device,
}: DeleteDeviceButtonProps) {
  const { t } = useTranslation("devices");
  const navigate = useNavigate();
  const { showSuccess } = useNotify();
  const deleteDevice = useDeleteDeviceMutation();
  const confirm = useConfirm();

  const handleConfirm = useCallback(() => {
    confirm.confirm(async () => {
      try {
        await deleteDevice.mutateAsync({ id: device.id, type: device.type });
        showSuccess(t("list.deleted", { name: device.name }));
        // Replace: "back" must not land on the deleted device.
        navigate(ROUTE_PATHS.devices, { replace: true });
      } catch {
        // Error surfaced by the mutation's onError toast.
      }
    });
  }, [confirm, deleteDevice, device, showSuccess, t, navigate]);
  return { device, t, deleteDevice, confirm, handleConfirm };
}
