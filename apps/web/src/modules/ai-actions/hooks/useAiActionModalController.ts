import { useAuth } from "@/modules/auth";
import { useCallback, useState } from "react";

import { useTranslation } from "react-i18next";

import type { AiAction } from "@/modules/ai-actions/domain/entities/AiAction";

import { useAiActionDecisions } from "@/modules/ai-actions/hooks/useAiActionDecisions";
import { useAiActionQuery } from "@/modules/ai-actions/application/queries/useAiActions";

export interface AiActionModalProps {
  /** The line that was clicked: the header shows it while the rest loads. */
  action: AiAction | null;
  onClose: () => void;
}
export function useAiActionModalController({
  action: line,
  onClose,
}: AiActionModalProps) {
  const { t } = useTranslation("aiActions");
  const { t: tCommon } = useTranslation("common");
  const detailQuery = useAiActionQuery(line?.id ?? null);
  const admin = useAuth().user?.active?.role === "ADMIN";
  // The modal stays mounted from one action to the next: closing clears it.
  const [adjustingId, setAdjustingId] = useState<string | null>(null);
  const close = useCallback(() => {
    setAdjustingId(null);
    onClose();
  }, [onClose]);
  const { approve, refuse, adjust, assume, giveBack, confirm, retry, busy } =
    useAiActionDecisions(close);
  const detail = detailQuery.data;
  // The detail is the newer of the two: the list can still be refreshing.
  const action = detail ?? line;
  return {
    t,
    tCommon,
    detailQuery,
    admin,
    adjustingId,
    setAdjustingId,
    close,
    approve,
    refuse,
    adjust,
    assume,
    giveBack,
    confirm,
    retry,
    busy,
    detail,
    action,
  };
}
