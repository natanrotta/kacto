import { useRef } from "react";
import { Box, Button, Flex } from "@chakra-ui/react";
import { retryDeadline } from "@/core/errors/AppError";
import { SettingsHeader } from "@/design-system/layout/SettingsHeader";
import { Panel } from "@/design-system/layout/Panel";
import { PanelToolbar } from "@/design-system/layout/PanelToolbar";
import { FilterMenu } from "@/design-system/navigation/FilterMenu";
import { EmptyState } from "@/design-system/feedback/EmptyState";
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
  const trigger = useRef<HTMLButtonElement | null>(null);
  const toolbar = useRef<HTMLDivElement>(null);
  const selectedCount = selected.length;
  return (
    <>
      <SettingsHeader section="trash" />
      <Panel
        maxH={rows.length > 0 ? "75dvh" : undefined}
        onFocusCapture={(event) => {
          if (event.target instanceof HTMLButtonElement)
            trigger.current = event.target;
        }}
      >
        <PanelToolbar
          layout={
            selectedCount > 0 && (
              <Flex align="center" gap="2" wrap="wrap">
                <Button variant="ghost" onClick={clear}>
                  {t("trash.clear")}
                </Button>
                <Button
                  onClick={() => choose({ kind: "selection", items: selected })}
                >
                  <FiRotateCcw />
                  {t("trash.restoreCount", { count: selectedCount })}
                </Button>
              </Flex>
            )
          }
        >
          <Box ref={toolbar} maxW="full">
            <FilterMenu
              label={t("trash.entities")}
              icon={FiFilter}
              value={entity}
              options={options}
              onChange={change}
            />
          </Box>
        </PanelToolbar>
        {list.isError && !list.isFetchNextPageError && (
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
        {list.isPending ? (
          <TableSkeleton
            hasAvatar={false}
            columns={view.compact ? 2 : 3}
            rows={4}
          />
        ) : rows.length > 0 ? (
          <TrashTable
            view={view}
            footer={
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
        ) : (
          !list.isError && (
            <EmptyState
              title={t("trash.empty")}
              description={t("trash.emptyHint")}
              icon={FiTrash2}
              size="md"
            />
          )
        )}
      </Panel>
      {view.targets.length > 0 && (
        <RestoreTrashModal
          view={view}
          finalFocusEl={() =>
            trigger.current?.isConnected
              ? trigger.current
              : (toolbar.current?.querySelector("button") ?? null)
          }
        />
      )}
    </>
  );
}
