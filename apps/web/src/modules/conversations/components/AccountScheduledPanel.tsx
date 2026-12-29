import { Box, Button, Skeleton, Stack, Text } from "@chakra-ui/react";
import {
  INSTAGRAM_TEXT_MAX_BYTES,
  OFFICIAL_TEXT_MAX,
} from "@kacto/shared-types";
import { SettingsHeader } from "@/design-system/layout/SettingsHeader";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { LoadMoreFooter } from "@/design-system/feedback/LoadMoreFooter";
import { retryDeadline } from "@/core/errors/AppError";
import { useAccountScheduledPanelController } from "@/modules/conversations/hooks/useAccountScheduledPanelController";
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
    items,
    editing,
    setEditing,
    canceling,
    setCanceling,
    cancel,
    confirm,
  } = useAccountScheduledPanelController();
  return (
    <>
      <SettingsHeader section="scheduled-messages" />
      <Stack gap="3">
        {query.isPending ? (
          <Skeleton h="20" />
        ) : query.isError && !query.data ? (
          <Button variant="outline" onClick={() => void query.refetch()}>
            {t("common:actions.retry")}
          </Button>
        ) : !items.length ? (
          <Text color="text.muted" textAlign="center" py="6">
            {t("tools.none")}
          </Text>
        ) : null}
        {items.length > 0 && (
          <DataTable
            ariaLabel={t("scheduled.listLabel")}
            rows={items}
            getRowId={(item) => item.id}
            minWidth="720px"
            rowHeight="76px"
            actionsWidth="84px"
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
                      {item.status === "FAILED" ? (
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
                message={item}
                isDisabled={cancel.isPending}
                onEdit={() => setEditing(item)}
                onCancel={() => setCanceling(item)}
              />
            )}
          />
        )}
        {query.hasNextPage && (
          <LoadMoreFooter
            failed={query.isFetchNextPageError}
            retryAt={retryDeadline(query)}
            isLoading={query.isFetching}
            onLoadMore={() =>
              void query.fetchNextPage({ cancelRefetch: false })
            }
          />
        )}
      </Stack>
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
        confirmLabel={t("scheduled.cancelConfirm")}
        isLoading={cancel.isPending}
      />
    </>
  );
}
