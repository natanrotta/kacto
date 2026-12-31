import { memo, type Ref } from "react";
import { chakra, Box, Flex, Icon, IconButton, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import {
  FiAlertCircle,
  FiEdit2,
  FiTrash2,
} from "@/design-system/foundations/icons";
import {
  ActionMenu,
  type ActionMenuItem,
} from "@/design-system/actions/ActionMenu";
import { AgentAvatar } from "@/entities/assignees/AgentAvatar";
import { formatSchedule } from "@/shared/utils/date/scheduleInput";
import type { ScheduledMessage } from "@/modules/conversations/domain/entities/ScheduledMessage";

interface ScheduledMessageRowProps {
  message: ScheduledMessage;
  highlightRef?: Ref<HTMLLIElement>;
  /** Nothing can be changed now (the composer is blocked too). */
  isDisabled: boolean;
  onEdit: (message: ScheduledMessage) => void;
  onCancel: (message: ScheduledMessage) => void;
}

/** One scheduled message of the strip: when, what, and why it failed. What an
 *  agent scheduled says so, and is only canceled: the text is the agent's. */
export const ScheduledMessageRow = memo(function ScheduledMessageRow({
  message,
  highlightRef,
  isDisabled,
  onEdit,
  onCancel,
}: ScheduledMessageRowProps) {
  const { t } = useTranslation("conversations");
  const { author } = message;
  const isFailed = message.status === "FAILED";
  const when = t("scheduled.when", formatSchedule(message.scheduledAt));
  return (
    <chakra.li
      display="flex"
      ref={highlightRef}
      tabIndex={highlightRef ? -1 : undefined}
      bg={highlightRef ? "bg.brand.subtle" : undefined}
      borderRadius="md"
      alignItems="flex-start"
      gap="2"
      py="1.5"
      data-cy="scheduled-message"
      data-status={message.status}
    >
      <Box flex="1" minW={0}>
        <Text
          textStyle="numeric"
          fontSize="xs"
          color={isFailed ? "status.error.fg" : "text.muted"}
        >
          {message.status === "PAUSED"
            ? t("scheduled.pausedAt", { when })
            : isFailed
              ? t("scheduled.failedAt", { when })
              : when}
        </Text>
        {author.type === "agent" ? (
          <Flex
            align="center"
            gap="1"
            mt="0.5"
            data-cy="scheduled-message-agent"
          >
            <AgentAvatar color={author.color} size={14} />
            <Text fontSize="xs" color="text.secondary" truncate>
              {author.name}
            </Text>
          </Flex>
        ) : null}
        <Text fontSize="sm" color="text.primary" lineClamp={2}>
          {message.body}
        </Text>
        {message.cancelOnReply && message.status === "SCHEDULED" ? (
          <Text fontSize="xs" color="text.muted">
            {t("scheduled.cancelsOnReply")}
          </Text>
        ) : null}
        {message.error ? (
          <Flex align="center" gap="1" mt="0.5" color="status.error.fg">
            <Icon boxSize="3" aria-hidden>
              <FiAlertCircle />
            </Icon>
            <Text fontSize="xs" data-cy="scheduled-message-error">
              {message.error.message}
            </Text>
          </Flex>
        ) : null}
      </Box>
      <ScheduledActions
        message={message}
        isDisabled={isDisabled}
        onCancel={onCancel}
        onEdit={onEdit}
      />
    </chakra.li>
  );
});

export function ScheduledActions({
  menuLabel,
  message,
  isDisabled,
  onCancel,
  onEdit,
}: Omit<ScheduledMessageRowProps, "highlightRef"> & { menuLabel?: string }) {
  const { t } = useTranslation("conversations");
  const editLabel = t(
    message.status === "FAILED" || message.status === "PAUSED"
      ? "scheduled.reschedule"
      : "common:actions.edit",
  );
  const cancelLabel = t("common:actions.cancel");
  const canEdit = message.author.type !== "agent";
  if (menuLabel) {
    const items: ActionMenuItem[] = [];
    if (canEdit)
      items.push({
        label: editLabel,
        icon: FiEdit2,
        onClick: () => onEdit(message),
      });
    items.push({
      label: cancelLabel,
      icon: FiTrash2,
      isDanger: true,
      onClick: () => onCancel(message),
    });
    return (
      <ActionMenu
        triggerLabel={menuLabel}
        disabled={isDisabled}
        items={items}
      />
    );
  }
  return (
    <>
      {canEdit && (
        <IconButton
          variant={"quiet" as "ghost"}
          size="xs"
          aria-label={editLabel}
          disabled={isDisabled}
          onClick={() => onEdit(message)}
          data-cy="scheduled-message-edit"
        >
          <Icon boxSize="3.5">
            <FiEdit2 />
          </Icon>
        </IconButton>
      )}
      <IconButton
        variant={"quiet" as "ghost"}
        size="xs"
        aria-label={cancelLabel}
        disabled={isDisabled}
        onClick={() => onCancel(message)}
        data-cy="scheduled-message-cancel"
      >
        <Icon boxSize="3.5">
          <FiTrash2 />
        </Icon>
      </IconButton>
    </>
  );
}
