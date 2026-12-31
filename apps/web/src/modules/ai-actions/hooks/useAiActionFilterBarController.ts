import { useMemo, type ReactNode } from "react";

import { useTranslation } from "react-i18next";
import { AI_ACTION_TARGET_TYPES } from "@kacto/shared-types";
import { STATUS_TONES } from "@/modules/ai-actions/utils/aiActionDisplay";

import { type FilterMenuOption } from "@/design-system/navigation/FilterMenu";
import type {
  AiActionListTab,
  AiActionStatus,
  AiActionTargetType,
} from "@/modules/ai-actions/domain/entities/AiAction";
import { useAgentsListQuery } from "@/modules/ai-actions/application/queries/useAgents";
import {
  type AiActionFilters,
  HISTORY_PERIODS,
  HISTORY_STATUSES,
  type HistoryPeriod,
} from "@/modules/ai-actions/utils/aiActionFilters";

export const ALL = "all";

export interface AiActionFilterBarProps {
  tab: AiActionListTab;
  filters: AiActionFilters;
  onChange: (patch: Partial<AiActionFilters>) => void;
  onClear: () => void;
  /** At the end of the bar: how Pendentes is laid out. */
  trailing?: ReactNode;
}
export function useAiActionFilterBarController({
  tab,
  filters,
  onChange,
  onClear,
  trailing,
}: AiActionFilterBarProps) {
  const { t } = useTranslation("aiActions");
  const { data: agents } = useAgentsListQuery();

  const agentOptions = useMemo<FilterMenuOption<string>[]>(
    () => [
      { value: ALL, label: t("filters.allAgents") },
      ...(agents ?? []).map(({ id, name }) => ({ value: id, label: name })),
    ],
    [agents, t],
  );
  const typeOptions = useMemo<
    FilterMenuOption<AiActionTargetType | typeof ALL>[]
  >(
    () => [
      { value: ALL, label: t("filters.allTypes") },
      ...AI_ACTION_TARGET_TYPES.map((type) => ({
        value: type,
        label: t(`targets.${type}`),
      })),
    ],
    [t],
  );
  const statusOptions = useMemo<
    FilterMenuOption<AiActionStatus | typeof ALL>[]
  >(
    () => [
      { value: ALL, label: t("filters.allStatuses") },
      ...HISTORY_STATUSES.map((status) => ({
        value: status,
        label: t(`statuses.${status}`),
        tone: STATUS_TONES[status],
      })),
    ],
    [t],
  );
  const periodOptions = useMemo<FilterMenuOption<HistoryPeriod>[]>(
    () =>
      HISTORY_PERIODS.map((period) => ({
        value: period,
        label: t(`filters.periods.${period}`),
      })),
    [t],
  );
  return {
    tab,
    filters,
    onChange,
    onClear,
    trailing,
    t,
    agentOptions,
    typeOptions,
    statusOptions,
    periodOptions,
  };
}
