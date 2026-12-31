import { useEffect, useState } from "react";

import type { AccountHistoryDTO } from "@kacto/shared-types";
import { useTranslation } from "react-i18next";
import { useFeature } from "@/core/access/FeatureContext";
import { retryDeadline } from "@/core/errors/AppError";

import { useAiActionQuery } from "@/modules/ai-actions";

import { useNotify } from "@/shared/hooks/useNotify";
import { useRetryBlocked } from "@/shared/hooks/useRetryBlocked";

export interface ActivityTimelineProps {
  /** The history, read by the module it belongs to. */
  query: {
    data: AccountHistoryDTO | undefined;
    isPending: boolean;
    isError: boolean;
    isFetching: boolean;
    isPlaceholderData?: boolean;
    error: unknown;
    errorUpdatedAt: number;
    refetch: () => Promise<unknown>;
  };
  /** What will show here, said while nothing does. */
  emptyDescription: string;
  /** Says which deal each line is about: the history of a contact tells many
   *  together. */
  showsDeals?: boolean;
}
export function useActivityTimelineController({
  query,
  emptyDescription,
  showsDeals = false,
}: ActivityTimelineProps) {
  const { t } = useTranslation(["activity", "common", "contacts"]);
  const { showError } = useNotify();
  const wait = useRetryBlocked(retryDeadline(query));
  const [actionId, setActionId] = useState<string | null>(null);
  const canViewAction = useFeature("AI_ACTIONS");
  const action = useAiActionQuery(canViewAction ? actionId : null);

  const { isError: isActionError, error: actionError } = action;
  useEffect(() => {
    if (!isActionError) return;
    showError(actionError, t("actionError"));
    setActionId(null);
  }, [isActionError, actionError, showError, t]);
  return {
    query,
    emptyDescription,
    showsDeals,
    t,
    wait,
    actionId,
    setActionId,
    canViewAction,
    action,
  };
}
