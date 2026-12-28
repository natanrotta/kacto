import { useTranslation } from "react-i18next";

import { useConfirm } from "@/shared/hooks/useConfirm";
import { useNotify } from "@/shared/hooks/useNotify";

import { useDeviceHistorySyncQuery } from "@/modules/devices/application/queries/useHistorySyncs";
import { useStartHistorySyncMutation } from "@/modules/devices/application/mutations/useHistorySyncsMutations";

export function useHistorySyncController({ deviceId }: { deviceId: string }) {
  const { t } = useTranslation("devices");
  const { showSuccess } = useNotify();
  const active = useDeviceHistorySyncQuery(deviceId);
  const startSync = useStartHistorySyncMutation();
  const syncConfirm = useConfirm();

  const handleConfirm = () =>
    syncConfirm.confirm(async (id) => {
      try {
        await startSync.mutateAsync(id);
        showSuccess(t("detail.historySync.started"));
      } catch {
        // Error surfaced by the mutation's onError toast.
      }
    });
  return { deviceId, t, active, startSync, syncConfirm, handleConfirm };
}
