import { useEffect, useState } from "react";

import { useTranslation } from "react-i18next";

import { useConfirm } from "@/shared/hooks/useConfirm";
import { useNotify } from "@/shared/hooks/useNotify";

import { formatFullPhone } from "@/shared/utils/phone/phone";
import {
  useAiNotifierPairing,
  useRemoveAiNotifier,
  type AiNotifier,
} from "@/modules/ai-actions";

export interface NotifierSectionProps {
  notifier: AiNotifier | null;
}
export function useNotifierSectionController({
  notifier,
}: NotifierSectionProps) {
  const { t } = useTranslation("settings");
  const { showInfo, showSuccess } = useNotify();
  const [isPairing, setIsPairing] = useState(false);
  const pairing = useAiNotifierPairing(isPairing);
  const remove = useRemoveAiNotifier();
  const removal = useConfirm();

  const isConnected = notifier?.status === "CONNECTED";
  const number = notifier?.number ? formatFullPhone(notifier.number) : null;
  const hasPaired = isPairing && pairing.state === "connected";

  // The phone read the code: the pairing closes once the settings say so too,
  // so the number never flashes as not connected in between.
  useEffect(() => {
    if (!hasPaired || !isConnected) return;
    setIsPairing(false);
    showSuccess(t("approvals.notifier.connectedToast"));
  }, [hasPaired, isConnected, showSuccess, t]);

  const handleRemove = () =>
    removal.confirm(() =>
      remove.mutate(undefined, {
        onSuccess: () => showInfo(t("approvals.notifier.removedToast")),
      }),
    );
  return {
    notifier,
    t,
    isPairing,
    setIsPairing,
    pairing,
    remove,
    removal,
    isConnected,
    number,
    hasPaired,
    handleRemove,
  };
}
