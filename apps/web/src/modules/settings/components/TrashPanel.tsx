import { useRef } from "react";
import { Box, Button, chakra } from "@chakra-ui/react";
import { PICKER_SEARCH_MAX_LENGTH } from "@kacto/shared-types";
import { refreshFeedback, useLoadingPhase } from "@/design-system/motion";
import { SelectionBar } from "@/design-system/actions/SelectionBar";
import { DayRangeFilterMenu } from "@/design-system/navigation/DayRangeFilterMenu";
import { retryDeadline } from "@/core/errors/AppError";
import { SettingsHeader } from "@/design-system/layout/SettingsHeader";
import { Panel } from "@/design-system/layout/Panel";
import { PanelToolbar } from "@/design-system/layout/PanelToolbar";
import { FilterMenu } from "@/design-system/navigation/FilterMenu";
import {
  EmptyState,
  SearchEmptyState,
} from "@/design-system/feedback/EmptyState";
import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";
import { RetryNotice } from "@/design-system/feedback/RetryNotice";
import { TableSkeleton } from "@/design-system/feedback/TableSkeleton";
import {
  FiFilter,
  FiRotateCcw,
  FiTrash2,
} from "@/design-system/foundations/icons";
import {
  useTrashController,
  type TrashProps,
} from "../hooks/useTrashController";
import { TrashTable } from "./TrashTable";
import { RestoreTrashModal } from "./RestoreTrashModal";

export function TrashPanel(props: TrashProps) {
  const view = useTrashController(props);
  const { t, options, entity, change, list, rows, selected, clear, choose } =
    view;
  const phase = useLoadingPhase(list.isPending, "trash");
  const trigger = useRef<HTMLButtonElement | null>(null);
  const lastCheckbox = useRef<HTMLInputElement>(null);
  const typeFilter = useRef<HTMLDivElement>(null);
  const filterButton = () =>
    typeFilter.current?.querySelector("button") ?? null;
  const clearSelection = () => {
    clear();
    const box = lastCheckbox.current;
    (box?.isConnected && !box.disabled ? box : filterButton())?.focus();
  };
  const selectedCount = selected.length;
  return (
    <>
      <SettingsHeader section="trash" />
      <Panel
        {...refreshFeedback(view.refreshing)}
        maxH={rows.length > 0 ? "75dvh" : undefined}
        mb={selectedCount ? "20" : undefined}
        onFocusCapture={(event) => {
          const target = event.target;
          if (target instanceof HTMLButtonElement) trigger.current = target;
          if (target instanceof HTMLInputElement && target.type === "checkbox")
            lastCheckbox.current = target;
        }}
      >
        <PanelToolbar
          searchValue={view.search}
          onSearchChange={view.changeSearch}
          searchPlaceholder={t("trash.search")}
          maxLength={PICKER_SEARCH_MAX_LENGTH}
        >
          <DayRangeFilterMenu
            label={t("trash.deletedAt")}
            {...view.days}
            singleDayOnStart
            onChange={view.changeDays}
            onClear={view.clearDays}
          />
          <Box ref={typeFilter} maxW="full">
            <FilterMenu
              label={t("trash.entities")}
              icon={FiFilter}
              value={entity}
              options={options}
              onChange={change}
            />
          </Box>
        </PanelToolbar>
        {phase === "ready" &&
          !view.refreshing &&
          list.isError &&
          !list.isFetchNextPageError && (
            <Box p="4">
              <RetryNotice
                title={t("trash.error")}
                description={t("trash.refresh")}
                retryLabel={t("trash.retry")}
                disabled={list.isFetching}
                onRetry={() => void list.refetch()}
              />
            </Box>
          )}
        {phase !== "ready" ? (
          <TableSkeleton
            phase={phase}
            hasAvatar={false}
            columns={view.compact ? 2 : 3}
            rows={4}
          />
        ) : rows.length > 0 ? (
          <TrashTable
            key={view.tableKey}
            view={view}
            footer={
              !view.refreshing &&
              list.hasNextPage && (
                <LoadMoreFooter
                  failed={list.isFetchNextPageError}
                  retryAt={retryDeadline(list)}
                  isLoading={list.isFetching}
                  onLoadMore={() =>
                    void list.fetchNextPage({ cancelRefetch: false })
                  }
                />
              )
            }
          />
        ) : list.isError || view.refreshing ? null : view.filtered ? (
          <SearchEmptyState
            title={t("trash.noMatch")}
            onClear={view.resetFilters}
          />
        ) : (
          <EmptyState
            title={t("trash.empty")}
            description={t("trash.emptyHint")}
            icon={FiTrash2}
            size="md"
          />
        )}
      </Panel>
      {selectedCount > 0 && (
        <SelectionBar
          label={t("trash.selection")}
          count={selectedCount}
          isBusy={view.restore.isPending}
          onClear={clearSelection}
        >
          <Button
            size="sm"
            variant="ghost"
            aria-label={t("trash.restoreCount", { count: selectedCount })}
            title={t("trash.restore")}
            disabled={view.restore.isPending}
            onClick={(event) => {
              trigger.current = event.currentTarget;
              choose({ kind: "selection", items: selected });
            }}
          >
            <FiRotateCcw />
            <chakra.span data-caption="">{t("trash.restore")}</chakra.span>
          </Button>
        </SelectionBar>
      )}
      {view.targets.length > 0 && (
        <RestoreTrashModal
          view={view}
          finalFocusEl={() =>
            trigger.current?.isConnected ? trigger.current : filterButton()
          }
        />
      )}
    </>
  );
}
