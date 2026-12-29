import { useRetryBlocked } from "@/shared/hooks/useRetryBlocked";
import { retryDeadline } from "@/core/errors/AppError";
import { useMemo } from "react";

import { useTranslation } from "react-i18next";

import { dayOf } from "@/shared/utils/date/dayRange";
import type { AiAction } from "@/modules/ai-actions/domain/entities/AiAction";

import { useAiActionsListInfiniteQuery } from "@/modules/ai-actions/application/queries/useAiActions";

import {
  type AiActionFilters,
  toListFilter,
} from "@/modules/ai-actions/utils/aiActionFilters";

export interface HistoryActionsTabProps {
  /** What the bar shows. */
  filters: AiActionFilters;
  /** What the list asks for: the same, with the search settled. */
  applied: AiActionFilters;
  onFiltersChange: (patch: Partial<AiActionFilters>) => void;
  onFiltersClear: () => void;
  onOpen: (action: AiAction) => void;
}
export function useHistoryActionsTabController({
  filters,
  applied,
  onFiltersChange,
  onFiltersClear,
  onOpen,
}: HistoryActionsTabProps) {
  const { t } = useTranslation("aiActions");
  // "Today" moves on with the day.
  const today = dayOf(new Date());
  const listFilter = useMemo(
    () => toListFilter("history", applied, today),
    [applied, today],
  );
  const query = useAiActionsListInfiniteQuery("history", listFilter);
  const blocked = useRetryBlocked(retryDeadline(query));
  const rows = useMemo(
    () => query.data?.pages.flatMap((page) => page.items) ?? [],
    [query.data],
  );
  return {
    filters,
    onFiltersChange,
    onFiltersClear,
    onOpen,
    t,
    query,
    blocked,
    rows,
  };
}
