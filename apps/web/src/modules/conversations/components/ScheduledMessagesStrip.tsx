import { Button, Box, chakra, Flex, Icon } from "@chakra-ui/react";

import {
  FiChevronDown,
  FiChevronUp,
  FiClock,
} from "@/design-system/foundations/icons";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";

import { formatSchedule } from "@/shared/utils/date/scheduleInput";
import { ScheduleMessageModal } from "@/modules/conversations/components/ScheduleMessageModal";
import { ScheduledMessageRow } from "@/modules/conversations/components/ScheduledMessageRow";

import { summarizeScheduled } from "@/modules/conversations/utils/scheduledMessages";

import { useScheduledMessagesStripController } from "@/modules/conversations/hooks/useScheduledMessagesStripController";
import type { ScheduledMessagesStripProps } from "@/modules/conversations/hooks/useScheduledMessagesStripController";

/**
 * Above the composer, when the chat has messages that wait for their time or
 * that failed: one line that says how many and when the next goes, and opens
 * the list, where each one is edited (the same modal that schedules) or
 * canceled. A failed one says why, and stays until it is rescheduled or
 * canceled. Nothing is drawn for a chat with none.
 */
export function ScheduledMessagesStrip(props: ScheduledMessagesStripProps) {
  const {
    chatId,
    maxLength,
    isDisabled,
    t,
    showSuccess,
    listId,
    items,
    summary,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    cancel,
    isOpen,
    setIsOpen,
    editing,
    setEditing,
    canceling,
    setCanceling,
    closeEdit,
    closeCancel,
  } = useScheduledMessagesStripController(props);

  if (items.length === 0) return null;

  const { waiting, failed, next } = summarizeScheduled(items);
  const waitingCount = summary?.waiting ?? waiting.length;
  const failureCount = summary?.failed ?? failed.length;
  const nextAt = summary ? summary.nextAt : next?.scheduledAt;
  const confirmCancel = () => {
    if (!canceling) return;
    cancel.mutate(canceling.id, {
      onSuccess: () => showSuccess(t("scheduled.done.canceled")),
      onSettled: closeCancel,
    });
  };

  return (
    <Box
      borderRadius="lg"
      bg="bg.panel"
      borderWidth="1px"
      borderColor={failureCount > 0 ? "status.error.border" : "border.default"}
      data-cy="scheduled-messages"
    >
      <chakra.button
        type="button"
        display="flex"
        alignItems="center"
        gap="2"
        w="full"
        px="3"
        py="2"
        fontSize="xs"
        color="text.secondary"
        textAlign="start"
        borderRadius="lg"
        cursor="pointer"
        aria-expanded={isOpen}
        aria-controls={listId}
        onClick={() => setIsOpen((open) => !open)}
        _focusVisible={{
          outline: "2px solid",
          outlineColor: "border.focus",
          outlineOffset: "1px",
        }}
        data-cy="scheduled-messages-toggle"
      >
        <Icon boxSize="3.5" color="text.muted" aria-hidden>
          <FiClock />
        </Icon>
        <Flex flex="1" minW={0} wrap="wrap" columnGap="2">
          {waitingCount > 0 ? (
            <chakra.span data-cy="scheduled-messages-waiting">
              {t("scheduled.summary.waiting", { count: waitingCount })}
              {nextAt
                ? ` · ${t("scheduled.when", formatSchedule(nextAt))}`
                : ""}
            </chakra.span>
          ) : null}
          {failureCount > 0 ? (
            <chakra.span
              color="status.error.fg"
              data-cy="scheduled-messages-failed"
            >
              {t("scheduled.summary.failed", { count: failureCount })}
            </chakra.span>
          ) : null}
        </Flex>
        <Icon boxSize="3.5" color="text.muted" aria-hidden>
          {isOpen ? <FiChevronUp /> : <FiChevronDown />}
        </Icon>
      </chakra.button>
      {isOpen ? (
        <Box
          as="ul"
          id={listId}
          listStyleType="none"
          px="3"
          pb="1.5"
          maxH="200px"
          overflowY="auto"
          borderTopWidth="1px"
          borderColor="border.default"
          aria-label={t("scheduled.listLabel")}
        >
          {items.map((message) => (
            <ScheduledMessageRow
              key={message.id}
              message={message}
              isDisabled={isDisabled}
              onEdit={setEditing}
              onCancel={setCanceling}
            />
          ))}
          {hasNextPage && (
            <Button
              data-cy="scheduled-more"
              size="sm"
              variant="ghost"
              loading={isFetchingNextPage}
              onClick={() => void fetchNextPage()}
            >
              {isFetchNextPageError
                ? t("common:actions.retry")
                : t("common:searchSelect.loadMore")}
            </Button>
          )}
        </Box>
      ) : null}
      {editing ? (
        <ScheduleMessageModal
          isOpen
          onClose={closeEdit}
          chatId={chatId}
          editing={editing}
          maxLength={maxLength}
        />
      ) : null}
      <ConfirmDialog
        isOpen={canceling !== null}
        onClose={closeCancel}
        onConfirm={confirmCancel}
        title={t("scheduled.cancelTitle")}
        description={t("scheduled.cancelDescription")}
        confirmLabel={t("scheduled.cancelConfirm")}
        isLoading={cancel.isPending}
      />
    </Box>
  );
}
