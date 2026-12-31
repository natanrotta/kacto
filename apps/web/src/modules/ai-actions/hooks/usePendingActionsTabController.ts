import { useAuth } from "@/modules/auth";
import { useRetryBlocked } from "@/shared/hooks/useRetryBlocked";
import { retryDeadline } from "@/core/errors/AppError";
import { useCallback, useMemo, useState } from "react";
import { isAiActionRunning } from "@kacto/shared-types";

import { useTranslation } from "react-i18next";

import { type DataTableGroup } from "@/design-system/data/DataTable";

import { dayOf } from "@/shared/utils/date/dayRange";
import type { AiAction } from "@/modules/ai-actions/domain/entities/AiAction";

import { useAiActionDecisions } from "@/modules/ai-actions/hooks/useAiActionDecisions";
import { useAiActionsListInfiniteQuery } from "@/modules/ai-actions/application/queries/useAiActions";
import {
  isApprovalRequest,
  isOpenHandoff,
  isUnconfirmed,
} from "@/modules/ai-actions/utils/aiActionDisplay";
import {
  type AiActionFilters,
  hasActiveFilters,
  toListFilter,
} from "@/modules/ai-actions/utils/aiActionFilters";

export type Layout = "list" | "byType";

export interface PendingActionsTabProps {
  /** What the bar shows. */
  filters: AiActionFilters;
  /** What the list asks for: the same, with the search settled. */
  applied: AiActionFilters;
  onFiltersChange: (patch: Partial<AiActionFilters>) => void;
  onFiltersClear: () => void;
  onOpen: (action: AiAction) => void;
}
export function usePendingActionsTabController({
  filters,
  applied,
  onFiltersChange,
  onFiltersClear,
  onOpen,
}: PendingActionsTabProps) {
  const { t } = useTranslation("aiActions");
  const [layout, setLayout] = useState<Layout>("list");
  const today = dayOf(new Date());
  const listFilter = useMemo(
    () => toListFilter("pending", applied, today),
    [applied, today],
  );
  const query = useAiActionsListInfiniteQuery("pending", listFilter);
  const admin = useAuth().user?.active?.role === "ADMIN";
  const blocked = useRetryBlocked(retryDeadline(query));
  const [adjusting, setAdjusting] = useState<AiAction | null>(null);
  const closeAdjust = useCallback(() => setAdjusting(null), []);
  const decisions = useAiActionDecisions(closeAdjust);
  const rows = useMemo(
    () => query.data?.pages.flatMap((page) => page.items) ?? [],
    [query.data],
  );
  const isFiltered = hasActiveFilters("pending", applied);

  const groups = useMemo<DataTableGroup<AiAction>[] | undefined>(() => {
    if (layout !== "byType") return undefined;
    return [
      {
        key: "approvals",
        label: t("pending.groups.approvals"),
        rows: rows.filter(isApprovalRequest),
      },
      {
        key: "handoffs",
        label: t("pending.groups.handoffs"),
        rows: rows.filter(isOpenHandoff),
      },
      {
        key: "unconfirmed",
        label: t("pending.groups.unconfirmed"),
        rows: rows.filter(isUnconfirmed),
      },
      {
        key: "running",
        label: t("pending.groups.running"),
        rows: rows.filter(({ status }) => isAiActionRunning(status)),
      },
    ].filter((group) => group.rows.length > 0);
  }, [layout, rows, t]);
  return {
    filters,
    onFiltersChange,
    onFiltersClear,
    onOpen,
    t,
    layout,
    setLayout,
    query,
    admin,
    blocked,
    adjusting,
    setAdjusting,
    closeAdjust,
    decisions,
    rows,
    isFiltered,
    groups,
  };
}
