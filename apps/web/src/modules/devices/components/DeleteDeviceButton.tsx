import { Button } from "@chakra-ui/react";

import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";

import { useDeleteDeviceButtonController } from "@/modules/devices/hooks/useDeleteDeviceButtonController";
import type { DeleteDeviceButtonProps } from "@/modules/devices/hooks/useDeleteDeviceButtonController";

/** Deletes the open device, after a confirmation, and goes back to the list. */
export function DeleteDeviceButton(props: DeleteDeviceButtonProps) {
  const { device, t, deleteDevice, confirm, handleConfirm } =
    useDeleteDeviceButtonController(props);

  return (
    <>
      <Button
        // The recipe's destructive outline; Chakra's generated types don't know
        // custom variant names.
        variant={"dangerOutline" as "outline"}
        size="sm"
        onClick={() => confirm.requestConfirm(device.id)}
      >
        {t("detail.delete")}
      </Button>
      <ConfirmDialog
        isOpen={confirm.isOpen}
        onClose={confirm.cancel}
        onConfirm={handleConfirm}
        title={t("list.deleteConfirm.title", { name: device.name })}
        description={
          device.type === "WHATSAPP"
            ? t("list.deleteConfirm.description")
            : `${t("list.deleteConfirm.description")} ${t(`detail.deleteConfirm.keeps.${device.type}`)}`
        }
        confirmLabel={t("detail.delete")}
        isDanger
        isLoading={deleteDevice.isPending}
      />
    </>
  );
}
