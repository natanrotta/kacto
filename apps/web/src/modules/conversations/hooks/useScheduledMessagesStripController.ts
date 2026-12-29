import { useCallback, useId, useState } from "react";

import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";

import { useScheduledMessagesQuery } from "@/modules/conversations/application/queries/useScheduledMessages";
import { useCancelScheduledMessage } from "@/modules/conversations/application/mutations/useScheduledMessagesMutations";

import type { ScheduledMessage } from "@/modules/conversations/domain/entities/ScheduledMessage";

export interface ScheduledMessagesStripProps {
  chatId: string;
  floating?: HTMLDivElement | null;
  /** Characters the chat's channel takes, for an edit. */
  maxLength: number;
  /** The composer is blocked: the list is read, not changed. */
  isDisabled?: boolean;
}
export function useScheduledMessagesStripController({
  chatId,
  maxLength,
  isDisabled = false,
}: ScheduledMessagesStripProps) {
  const { t } = useTranslation("conversations");
  const { showSuccess } = useNotify();
  const listId = useId();
  const {
    items,
    summary,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
  } = useScheduledMessagesQuery(chatId);
  const cancel = useCancelScheduledMessage(chatId);
  const [isOpen, setIsOpen] = useState(false);
  const [editing, setEditing] = useState<ScheduledMessage | null>(null);
  const [canceling, setCanceling] = useState<ScheduledMessage | null>(null);

  const closeEdit = useCallback(() => setEditing(null), []);
  const closeCancel = useCallback(() => setCanceling(null), []);
  return {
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
  };
}
