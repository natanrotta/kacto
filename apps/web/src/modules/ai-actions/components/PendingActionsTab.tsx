import { useLoadingPhase, refreshFeedback } from "@/design-system/motion";
import { useMemo } from "react";

import { Box, Flex, Text } from "@chakra-ui/react";

import {
  FiCheck,
  FiGrid,
  FiList,
  FiSearch,
} from "@/design-system/foundations/icons";
import { TableSkeleton } from "@/design-system/feedback/TableSkeleton";
import {
  DataTable,
  type DataTableColumn,
} from "@/design-system/data/DataTable";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { RetryNotice } from "@/design-system/feedback/RetryNotice";
import { LoadMoreButton } from "@/design-system/feedback/LoadMoreButton";
import { Panel } from "@/design-system/layout/Panel";
import { SegmentedControl } from "@/design-system/forms/SegmentedControl";
import { StatusBadge } from "@/design-system/data/StatusBadge";

import type { AiAction } from "@/modules/ai-actions/domain/entities/AiAction";
import { AdjustActionModal } from "@/modules/ai-actions/components/AdjustActionModal";
import { AiActionCell } from "@/modules/ai-actions/components/AiActionCell";
import { AiActionDeadline } from "@/modules/ai-actions/components/AiActionDeadline";
import { AiActionFilterBar } from "@/modules/ai-actions/components/AiActionFilterBar";
import { AiActionWhen } from "@/modules/ai-actions/components/AiActionWhen";
import { PendingActionAnswers } from "@/modules/ai-actions/components/PendingActionAnswers";

import {
  contextOf,
  isOpenHandoff,
} from "@/modules/ai-actions/utils/aiActionDisplay";

import { usePendingActionsTabController } from "@/modules/ai-actions/hooks/usePendingActionsTabController";
import type { Layout } from "@/modules/ai-actions/hooks/usePendingActionsTabController";
import type { PendingActionsTabProps } from "@/modules/ai-actions/hooks/usePendingActionsTabController";

/**
 * "Pendentes": what waits for the user, the newest first, and what they
 * approved while it runs. An approval and a handoff are answered on the line,
 * and an approval shows until when; a line opens the action.
 */
export function PendingActionsTab(props: PendingActionsTabProps) {
  const {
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
  } = usePendingActionsTabController(props);
  const phase = useLoadingPhase(query.isPending, "primary");

  const columns = useMemo<DataTableColumn<AiAction>[]>(
    () => [
      {
        key: "request",
        header: t("pending.columns.request"),
        width: "minmax(0, 2.4fr)",
        render: (action) => <AiActionCell action={action} avatarSize={30} />,
      },
      {
        key: "type",
        header: t("pending.columns.type"),
        width: "110px",
        render: (action) =>
          isOpenHandoff(action) ? (
            <StatusBadge status="info" label={t("types.handoff")} hideDot />
          ) : (
            <StatusBadge status="warning" label={t("types.approval")} hideDot />
          ),
      },
      {
        key: "context",
        header: t("pending.columns.context"),
        width: "minmax(0, 1.4fr)",
        render: (action) => {
          const context = contextOf(action);
          return (
            <Text fontSize="xs" color="text.secondary" truncate>
              {typeof context === "string" ? context : t(context.key)}
            </Text>
          );
        },
      },
      {
        key: "when",
        header: t("pending.columns.when"),
        width: "120px",
        render: (action) => (
          <Flex direction="column" lineHeight="1.4">
            <AiActionWhen at={action.createdAt} />
            {action.expiresAt ? (
              <AiActionDeadline at={action.expiresAt} />
            ) : null}
          </Flex>
        ),
      },
      {
        key: "answer",
        header: "",
        width: "190px",
        align: "end",
        render: (action) => (
          <PendingActionAnswers
            action={action}
            canApprove={admin}
            decisions={decisions}
            onAdjust={setAdjusting}
            onOpen={onOpen}
          />
        ),
      },
    ],
    [admin, t, decisions, onOpen, setAdjusting],
  );

  return (
    <Flex direction="column" gap="3" data-cy="pending-actions-tab">
      <AiActionFilterBar
        tab="pending"
        filters={filters}
        onChange={onFiltersChange}
        onClear={onFiltersClear}
        trailing={
          <SegmentedControl<Layout>
            ariaLabel={t("pending.layout.label")}
            value={layout}
            onChange={setLayout}
            options={[
              {
                value: "list",
                label: t("pending.layout.list"),
                icon: <FiList />,
              },
              {
                value: "byType",
                label: t("pending.layout.byType"),
                icon: <FiGrid />,
              },
            ]}
          />
        }
      />
      <Panel {...refreshFeedback(query.isPlaceholderData)}>
        {phase !== "ready" ? (
          <TableSkeleton phase={phase} columns={4} />
        ) : query.isError && !query.data ? (
          <Box p="4">
            <RetryNotice
              title={t("pending.error.title")}
              description={t("pending.error.description")}
              retryLabel={t("common:actions.retry")}
              disabled={blocked || query.isFetching}
              onRetry={() => void query.refetch()}
            />
          </Box>
        ) : rows.length === 0 ? (
          isFiltered ? (
            <EmptyState
              icon={FiSearch}
              size="sm"
              title={t("pending.noMatch.title")}
              description={t("pending.noMatch.description")}
              actionLabel={t("filters.clear")}
              onAction={onFiltersClear}
            />
          ) : (
            <EmptyState
              icon={FiCheck}
              title={t("pending.empty.title")}
              description={t("pending.empty.description")}
            />
          )
        ) : (
          <DataTable
            ariaLabel={t("pending.title")}
            columns={columns}
            rows={rows}
            groups={groups}
            getRowId={(action) => action.id}
            onRowClick={onOpen}
            rowHeight="60px"
            minWidth="900px"
            footer={
              query.hasNextPage ? (
                <Flex justify="center" px="4" py="3">
                  <LoadMoreButton
                    disabled={
                      blocked || query.isFetching || query.isPlaceholderData
                    }
                    onLoadMore={() => void query.fetchNextPage()}
                    loading={query.isFetchingNextPage}
                    failed={query.isFetchNextPageError}
                    label={t("list.loadMore")}
                  />
                </Flex>
              ) : undefined
            }
          />
        )}
      </Panel>
      {adjusting ? (
        <AdjustActionModal
          action={adjusting}
          isSending={decisions.busy?.decision === "adjust"}
          onClose={closeAdjust}
          onSubmit={(reason) => decisions.adjust(adjusting, reason)}
        />
      ) : null}
    </Flex>
  );
}
