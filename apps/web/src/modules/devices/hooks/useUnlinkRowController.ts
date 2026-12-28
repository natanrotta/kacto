import { useTranslation } from "react-i18next";

import { useConfirm } from "@/shared/hooks/useConfirm";
import { useNotify } from "@/shared/hooks/useNotify";

import { useUnlinkDeviceMutation } from "@/modules/devices/application/mutations/useDevicesMutations";

import type { WhatsAppDevice } from "@/modules/devices/domain/entities/Device";

export function useUnlinkRowController({ device }: { device: WhatsAppDevice }) {
  const { t } = useTranslation("devices");
  const { showSuccess } = useNotify();
  const unlinkDevice = useUnlinkDeviceMutation();
  const unlinkConfirm = useConfirm();

  const handleConfirmUnlink = () =>
    unlinkConfirm.confirm(async (id) => {
      try {
        await unlinkDevice.mutateAsync(id);
        showSuccess(t("detail.unlinked"));
      } catch {
        // Error surfaced by the mutation's onError toast.
      }
    });
  return { device, t, unlinkDevice, unlinkConfirm, handleConfirmUnlink };
}
