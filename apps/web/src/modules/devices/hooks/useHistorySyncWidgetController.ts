import { useEffect, useRef } from "react";

import { useTranslation } from "react-i18next";

import { useConfirm } from "@/shared/hooks/useConfirm";
import { useNotify } from "@/shared/hooks/useNotify";

import {
  useHistorySyncMinimized,
  useHistorySyncsQuery,
} from "@/modules/devices/application/queries/useHistorySyncs";
import { useCancelHistorySyncMutation } from "@/modules/devices/application/mutations/useHistorySyncsMutations";

/** How long a finished or canceled import stays on screen. */
export const HISTORY_SYNC_HIDE_MS = 5_000;
export function useHistorySyncWidgetController() {
  const { t } = useTranslation("devices");
  const { showSuccess } = useNotify();
  const { syncs, dismiss } = useHistorySyncsQuery();
  const [isMinimized, setMinimized] = useHistorySyncMinimized();
  const cancelSync = useCancelHistorySyncMutation();
  const cancelConfirm = useConfirm();

  // A finished or canceled import leaves after a moment; one timer each.
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  useEffect(() => {
    for (const sync of syncs) {
      const leaves = sync.status === "DONE" || sync.status === "CANCELED";
      if (!leaves || timers.current.has(sync.id)) continue;
      timers.current.set(
        sync.id,
        setTimeout(() => {
          timers.current.delete(sync.id);
          dismiss(sync.id);
        }, HISTORY_SYNC_HIDE_MS),
      );
    }
  }, [syncs, dismiss]);
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((timer) => clearTimeout(timer));
  }, []);
  return {
    t,
    showSuccess,
    syncs,
    dismiss,
    isMinimized,
    setMinimized,
    cancelSync,
    cancelConfirm,
  };
}
