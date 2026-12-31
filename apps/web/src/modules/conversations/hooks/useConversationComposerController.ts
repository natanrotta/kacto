import { useChatNoteMutation } from "../application/mutations/useChatNoteMutation";
import { useCallback, useState, type KeyboardEvent } from "react";

import { CHANNEL_CAPABILITIES } from "@kacto/shared-types";
import { useTranslation } from "react-i18next";

import type { Device } from "@/modules/devices";
import { toTemplateContent, type FilledTemplate } from "@/modules/templates";
import { templatePreviewOf, type PreviewContent } from "@/modules/messaging";

import type { MessagingWindow } from "@/modules/conversations/hooks/useMessagingWindow";
import {
  composerSends,
  type ComposerContent,
} from "@/modules/conversations/utils/composerSends";
import { writeStateOf } from "@/modules/conversations/utils/messageActions";
import type { SendRequest } from "@/modules/conversations/utils/pendingSend";
import type { Chat } from "@/modules/conversations/domain/entities/Conversation";

const noop = () => undefined;

/** The message the next send answers ("Respondendo a…"). */
export interface QuoteDraft {
  messageId: string;
  /** The channel's id of it, which the bubble of the send finds it by. */
  waMessageId: string;
  author: string | null;
  /** A line of it. */
  text: string;
  fromMe: boolean;
}

export interface ConversationComposerProps {
  chat: Chat;
  device: Device;
  messagingWindow: MessagingWindow;
  /** The message the next send quotes. */
  quote?: QuoteDraft | null;
  /** Drops the quote: cancelled, or sent. Must be stable. */
  onQuoteClear?: () => void;
  /** Bumped to bring the focus to the field (a reply was asked). */
  focusRequest?: number;
  /** Must be stable. */
  floating?: HTMLDivElement | null;
  onNoteSaved?: () => void;
  onSend: (
    request: SendRequest,
    preview: PreviewContent,
    localSrc: string | null,
  ) => void;
}
export function useConversationComposerController({
  chat,
  device,
  messagingWindow,
  quote = null,
  onQuoteClear = noop,
  focusRequest = 0,
  onNoteSaved,
  onSend,
}: ConversationComposerProps) {
  const { t } = useTranslation("conversations");
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const [draft, setDraft] = useState("");
  /** The draft the schedule modal opened with; `null` while it is closed. */
  const [scheduleDraft, setScheduleDraft] = useState<string | null>(null);
  /** Bumped when the quote is dropped here: the field takes the focus back
   *  from the chip that is gone. */
  const [ownFocusRequest, setOwnFocusRequest] = useState(0);

  const [noteMode, setNoteMode] = useState(false);
  const [note, setNote] = useState("");
  const save = useChatNoteMutation(chat.id);
  const toggleNote = () => {
    if (save.isPending) return;
    setNoteMode((current) => !current);
    setOwnFocusRequest((count) => count + 1);
  };
  const saveNote = async ({ text }: ComposerContent) => {
    if (save.isPending || !text.trim()) return false;
    try {
      await save.mutateAsync({ body: text.trim() });
      setNote("");
      setNoteMode(false);
      setOwnFocusRequest((count) => count + 1);
      onNoteSaved?.();
    } catch {
      /* Keep the note for another attempt. */
    }
    // The normal draft and its attachment are separate and must survive.
    return false;
  };

  const isOfficial = device.type === "WHATSAPP_OFFICIAL";
  const isInstagram = device.type === "INSTAGRAM";
  const { outsideWindow } = CHANNEL_CAPABILITIES[device.type];
  const isWindowClosed =
    outsideWindow !== null && messagingWindow.state !== "open";
  const writeState = writeStateOf(device);
  const queues = writeState === "queued";
  const isBlocked = writeState === "blocked";

  const activeQuote = quote;

  const handleSubmit = async (content: ComposerContent): Promise<boolean> => {
    // The first message of the send quotes; a text that follows its file
    // goes on its own.
    composerSends(content, device.type).forEach((send, index) => {
      const quoted = index === 0 ? activeQuote : null;
      onSend(
        quoted
          ? {
              kind: "channel",
              message: send.message,
              replyToMessageId: quoted.messageId,
            }
          : { kind: "channel", message: send.message },
        quoted
          ? {
              ...send.preview,
              content: {
                ...send.preview.content,
                quotedWaMessageId: quoted.waMessageId,
              },
            }
          : send.preview,
        send.localSrc,
      );
    });
    if (activeQuote) onQuoteClear();
    return true;
  };

  const dropQuote = () => {
    onQuoteClear();
    setOwnFocusRequest((count) => count + 1);
  };

  // Esc in the field, or on the chip, drops the quote.
  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const { target } = event;
    if (noteMode) {
      if (event.key === "Escape" && !event.defaultPrevented) toggleNote();
      return;
    }
    if (
      event.key === "Escape" &&
      activeQuote &&
      target instanceof HTMLElement &&
      // Not a field of a layer (the models), which is elsewhere in the page.
      event.currentTarget.contains(target) &&
      (target instanceof HTMLTextAreaElement ||
        target.closest('[data-cy="reply-chip"]') !== null)
    ) {
      event.preventDefault();
      dropQuote();
    }
  };

  const handleTemplate = useCallback(
    (filled: FilledTemplate) =>
      onSend(
        { kind: "template", message: toTemplateContent(filled) },
        templatePreviewOf(filled),
        null,
      ),
    [onSend],
  );
  return {
    chat,
    device,
    messagingWindow,
    focusRequest,
    t,
    isPickerOpen,
    setIsPickerOpen,
    draft,
    setDraft,
    noteMode,
    note,
    setNote,
    toggleNote,
    saveNote,
    savingNote: save.isPending,
    scheduleDraft,
    setScheduleDraft,
    ownFocusRequest,
    isOfficial,
    isInstagram,
    isWindowClosed,
    canReopen: outsideWindow === "template",
    queues,
    isBlocked,
    activeQuote,
    handleSubmit,
    dropQuote,
    handleKeyDown,
    handleTemplate,
  };
}
