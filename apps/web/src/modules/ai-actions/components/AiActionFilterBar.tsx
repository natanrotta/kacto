import { Box, Button, Flex } from "@chakra-ui/react";

import {
  FiBot,
  FiCalendar,
  FiCircleDot,
  FiShapes,
} from "@/design-system/foundations/icons";
import { FilterBar } from "@/design-system/navigation/FilterBar";
import { FilterMenu } from "@/design-system/navigation/FilterMenu";
import type {
  AiActionStatus,
  AiActionTargetType,
} from "@/modules/ai-actions/domain/entities/AiAction";

import {
  hasActiveFilters,
  type HistoryPeriod,
} from "@/modules/ai-actions/utils/aiActionFilters";
import { useAiActionFilterBarController } from "@/modules/ai-actions/hooks/useAiActionFilterBarController";
import { ALL } from "@/modules/ai-actions/hooks/useAiActionFilterBarController";
import type { AiActionFilterBarProps } from "@/modules/ai-actions/hooks/useAiActionFilterBarController";

/**
 * The bar above Pendentes and Histórico: the search, the agent and what the
 * action is about; Histórico also has the status and the period.
 */
export function AiActionFilterBar(props: AiActionFilterBarProps) {
  const {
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
  } = useAiActionFilterBarController(props);

  return (
    <Flex align="center" gap="2" wrap="wrap" data-cy="ai-actions-filters">
      <Box w={{ base: "full", md: "260px" }}>
        <FilterBar
          size="sm"
          searchValue={filters.search}
          onSearchChange={(search) => onChange({ search })}
          searchPlaceholder={t("filters.search")}
        />
      </Box>
      <FilterMenu<string>
        label={t("filters.agent")}
        icon={FiBot}
        value={filters.agentId ?? ALL}
        allValue={ALL}
        options={agentOptions}
        onChange={(value) =>
          onChange({ agentId: value === ALL ? null : value })
        }
        dataCy="ai-actions-filter-agent"
      />
      <FilterMenu<AiActionTargetType | typeof ALL>
        label={t("filters.type")}
        icon={FiShapes}
        value={filters.targetType ?? ALL}
        allValue={ALL}
        options={typeOptions}
        onChange={(value) =>
          onChange({ targetType: value === ALL ? null : value })
        }
        dataCy="ai-actions-filter-type"
      />
      {tab === "history" ? (
        <>
          <FilterMenu<AiActionStatus | typeof ALL>
            label={t("filters.status")}
            icon={FiCircleDot}
            value={filters.status ?? ALL}
            allValue={ALL}
            options={statusOptions}
            onChange={(value) =>
              onChange({ status: value === ALL ? null : value })
            }
            dataCy="ai-actions-filter-status"
          />
          <FilterMenu<HistoryPeriod>
            label={t("filters.period")}
            icon={FiCalendar}
            value={filters.period}
            allValue={ALL}
            options={periodOptions}
            onChange={(period) => onChange({ period })}
            dataCy="ai-actions-filter-period"
          />
        </>
      ) : null}
      <Box flex="1" />
      {hasActiveFilters(tab, filters) ? (
        <Button
          variant="ghost"
          onClick={onClear}
          data-cy="ai-actions-filters-clear"
        >
          {t("filters.clear")}
        </Button>
      ) : null}
      {trailing}
    </Flex>
  );
}
