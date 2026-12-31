import { useLoadingPhase, refreshFeedback } from "@/design-system/motion";
import { Box, Button, Text } from "@chakra-ui/react";
import {
  PICKER_SEARCH_MAX_LENGTH,
  INSTAGRAM_TEXT_MAX_BYTES,
  OFFICIAL_TEXT_MAX,
} from "@kacto/shared-types";
import { Panel } from "@/design-system/layout/Panel";
import { PanelToolbar } from "@/design-system/layout/PanelToolbar";
import { DayRangeFilterMenu } from "@/design-system/navigation/DayRangeFilterMenu";
import {
  SearchEmptyState,
  EmptyState,
} from "@/design-system/feedback/EmptyState";
import { FiClock } from "@/design-system/foundations/icons";
import { SettingsHeader } from "@/design-system/layout/SettingsHeader";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";
import { retryDeadline } from "@/core/errors/AppError";
import { useAccountScheduledPanelController } from "@/modules/conversations/hooks/useAccountScheduledPanelController";
import { TableSkeleton } from "@/design-system/feedback/TableSkeleton";
import { DataTable } from "@/design-system/data/DataTable";
import { formatSchedule } from "@/shared/utils/date/scheduleInput";
import { ScheduledActions } from "./ScheduledMessageRow";
import { ScheduleMessageModal } from "./ScheduleMessageModal";

export function AccountScheduledPanel({
  onOpen,
}: {
  onOpen?: (chatId: string) => void;
}) {
  const {
    t,
    query,
    search,
    setSearch,
    days,
    changeDays,
    clearDays,
    filtered,
    reset,
    items,
    editing,
    setEditing,
    canceling,
    setCanceling,
    cancel,
    confirm,
  } = useAccountScheduledPanelController();
  const phase = useLoadingPhase(query.isPending, "scheduled-messages");
  return (
    <>
      <SettingsHeader section="scheduled-messages" />
      <Panel {...refreshFeedback(query.isPlaceholderData)}>
        {(items.length > 0 || search || filtered) && (
          <PanelToolbar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder={t("scheduled.search")}
            maxLength={PICKER_SEARCH_MAX_LENGTH}
          >
            <DayRangeFilterMenu
              label={t("scheduled.range")}
              {...days}
              onChange={changeDays}
              onClear={clearDays}
              allowFuture
              singleDayOnStart
              dataCy="scheduled-range"
            />
          </PanelToolbar>
        )}
        {phase !== "ready" ? (
          <TableSkeleton phase={phase} hasAvatar={false} columns={3} />
        ) : query.isError && !query.data ? (
          <Button variant="outline" onClick={() => void query.refetch()}>
            {t("common:actions.retry")}
          </Button>
        ) : !items.length && filtered ? (
          <SearchEmptyState title={t("scheduled.noMatch")} onClear={reset} />
        ) : !items.length ? (
          <EmptyState
            icon={FiClock}
            title={t("scheduled.empty")}
            description={t("scheduled.emptyDescription")}
          />
        ) : null}
        {phase === "ready" && items.length > 0 && (
          <DataTable
            ariaLabel={t("scheduled.listLabel")}
            rows={items}
            getRowId={(item) => item.id}
            minWidth="720px"
            rowHeight="76px"
            onRowClick={onOpen ? (item) => onOpen(item.chatId) : undefined}
            columns={[
              {
                key: "contact",
                header: t("newChat.contact"),
                render: (item) => (
                  <Box minW={0}>
                    <Text fontWeight="medium" truncate>
                      {item.chatName || t("unknownContact")}
                    </Text>
                    <Text color="text.muted" fontSize="xs" truncate>
                      {item.deviceName} ·{" "}
                      {t("common:deviceType." + item.channel)}
                    </Text>
                  </Box>
                ),
              },
              {
                key: "body",
                header: t("scheduled.modal.body"),
                width: "minmax(0,1.5fr)",
                render: (item) => (
                  <Box minW={0}>
                    <Text
                      lineClamp={2}
                      title={item.body}
                      overflowWrap="anywhere"
                    >
                      {item.body}
                    </Text>
                    {item.author.type === "agent" && (
                      <Text fontSize="xs" color="text.muted" truncate>
                        {item.author.name}
                      </Text>
                    )}
                  </Box>
                ),
              },
              {
                key: "delivery",
                header: t("scheduled.delivery"),
                render: (item) => {
                  const when = t(
                    "scheduled.when",
                    formatSchedule(item.scheduledAt),
                  );
                  return (
                    <Box minW={0}>
                      {item.status === "PAUSED" ? (
                        <Text color="text.muted">
                          {t("scheduled.pausedAt", { when })}
                        </Text>
                      ) : item.status === "FAILED" ? (
                        <>
                          <Text color="status.error.fg">
                            {t("scheduled.failedAt", { when })}
                          </Text>
                          <Text
                            fontSize="xs"
                            title={item.error?.message}
                            lineClamp={2}
                          >
                            {item.error?.message}
                          </Text>
                        </>
                      ) : (
                        <>
                          <Text textStyle="numeric">{when}</Text>
                          {item.cancelOnReply && (
                            <Text fontSize="xs" color="text.muted">
                              {t("scheduled.cancelsOnReply")}
                            </Text>
                          )}
                        </>
                      )}
                    </Box>
                  );
                },
              },
            ]}
            renderRowActions={(item) => (
              <ScheduledActions
                menuLabel={t("common:actions.forItem", {
                  name: item.chatName || t("unknownContact"),
                })}
                message={item}
                isDisabled={cancel.isPending}
                onEdit={() => setEditing(item)}
                onCancel={() => setCanceling(item)}
              />
            )}
          />
        )}
        {phase === "ready" && query.hasNextPage && (
          <LoadMoreFooter
            failed={query.isFetchNextPageError}
            retryAt={retryDeadline(query)}
            isLoading={query.isFetching}
            onLoadMore={() =>
              void query.fetchNextPage({ cancelRefetch: false })
            }
          />
        )}
      </Panel>
      {editing && (
        <ScheduleMessageModal
          isOpen
          onClose={() => setEditing(null)}
          chatId={editing.chatId}
          editing={editing}
          maxLength={
            editing.channel === "INSTAGRAM"
              ? INSTAGRAM_TEXT_MAX_BYTES
              : OFFICIAL_TEXT_MAX
          }
        />
      )}
      <ConfirmDialog
        isOpen={!!canceling}
        onClose={() => setCanceling(null)}
        onConfirm={confirm}
        title={t("scheduled.cancelTitle")}
        description={t("scheduled.cancelDescription")}
        cancelLabel={t("common:actions.back")}
        isLoading={cancel.isPending}
      />
    </>
  );
}
