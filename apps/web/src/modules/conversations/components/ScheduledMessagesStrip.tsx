import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { formatTime } from "@/shared/utils/date/date";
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

const HOUR_MS = 60 * 60 * 1000;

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

  const { waiting, failed, next } = summarizeScheduled(items);
  const waitingCount = summary?.waiting ?? waiting.length;
  const failureCount = summary?.failed ?? failed.length;
  const nextAt = summary ? summary.nextAt : next?.scheduledAt;
  const [now, setNow] = useState(() => Date.now());
  const [highlight, setHighlight] = useState<string | null>(null);
  const row = useRef<HTMLLIElement>(null);
  const near = waiting.find((item) => Date.parse(item.scheduledAt) > now);
  const targetTime = near?.scheduledAt ?? nextAt;
  const at = targetTime ? Date.parse(targetTime) : 0;
  const soon = at > now && at - now <= HOUR_MS;
  useEffect(() => {
    if (!props.floating || !at) return;
    let timer: ReturnType<typeof setTimeout>;
    const update = () => {
      const current = Date.now();
      setNow(current);
      const delay = at - current;
      if (delay <= 0) return;
      // Wake at the one-hour mark and at dispatch, even for dates beyond the timer limit.
      const untilChange = delay > HOUR_MS ? delay - HOUR_MS : delay;
      timer = setTimeout(update, Math.min(untilChange, 24 * HOUR_MS));
    };
    update();
    return () => clearTimeout(timer);
  }, [at, props.floating]);
  useEffect(() => {
    if (
      !near &&
      soon &&
      props.floating &&
      hasNextPage &&
      !isFetchingNextPage &&
      !isFetchNextPageError
    )
      void fetchNextPage({ cancelRefetch: false });
  }, [
    near,
    soon,
    props.floating,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    fetchNextPage,
  ]);
  useEffect(() => {
    if (!highlight || !isOpen) return;
    row.current?.scrollIntoView?.({ block: "nearest" });
    row.current?.focus({ preventScroll: true });
    const timer = setTimeout(() => setHighlight(null), 2500);
    return () => clearTimeout(timer);
  }, [highlight, isOpen]);
  if (items.length === 0) return null;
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
      {props.floating &&
        soon &&
        near &&
        !isOpen &&
        createPortal(
          <chakra.button
            type="button"
            data-cy="upcoming-schedule"
            aria-label={[
              t("tools.openSchedule"),
              formatTime(near.scheduledAt),
              near.body,
            ].join(" · ")}
            onClick={() => {
              setIsOpen(true);
              setHighlight(near.id);
            }}
            pointerEvents="auto"
            cursor="pointer"
            display="flex"
            alignItems="center"
            gap="3"
            maxW="min(90%, 380px)"
            py="2.5"
            px="3"
            borderRadius="xl"
            textAlign="start"
            borderWidth="1px"
            borderColor="status.scheduled.border"
            bg="status.scheduled.bg"
            _dark={{ bg: "bg.panel" }}
            color="status.scheduled.fg"
            shadow="md"
            _hover={{ bg: "status.scheduled.border" }}
          >
            <Flex
              as="span"
              bg="status.scheduled.border"
              borderRadius="full"
              p="2"
            >
              <Icon boxSize="4">
                <FiClock />
              </Icon>
            </Flex>
            <Box as="span" minW={0}>
              <chakra.span display="block" fontSize="xs" fontWeight="semibold">
                {t("tools.soon")} · {formatTime(near.scheduledAt)}
              </chakra.span>
              <chakra.span display="block" fontSize="sm" truncate>
                {near.body}
              </chakra.span>
            </Box>
            <Icon boxSize="4" ms="auto">
              <FiChevronDown />
            </Icon>
          </chakra.button>,
          props.floating,
        )}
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
              highlightRef={highlight === message.id ? row : undefined}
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
