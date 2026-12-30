import { useQuickTextSuggestions } from "./useQuickTextSuggestions";
import {
  useCallback,
  useEffect,
  useRef,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import { useTranslation } from "react-i18next";
import type { DeviceType } from "@kacto/shared-types";

import { useChannelFile } from "@/modules/messaging";

import type { TextBudget } from "@/modules/instagram";
import type { ComposerContent } from "@/modules/conversations/utils/composerSends";

export interface ChatComposerProps {
  channel: DeviceType;
  placeholder: string;
  /** The draft. It belongs to the caller, so it outlives what replaces the
   *  composer for a while (the closed window's bar). */
  text: string;
  onTextChange: (text: string) => void;
  /** Nothing can be written or sent now; what was written stays. */
  isDisabled?: boolean;
  /** It can be written, not sent: where it goes must be chosen first. */
  isSendBlocked?: boolean;
  /** A send is on its way and the draft waits for its answer. */
  isSending?: boolean;
  /** The file button; not for an answer to a comment. */
  canAttach?: boolean;
  /** The models button (official numbers). */
  onChooseTemplate?: () => void;
  /** The clock: schedules a message for later, starting from the draft. */
  onSchedule?: () => void;
  onToggleNote?: () => void;
  noteMode?: boolean;
  /** How much of the channel's limit the text uses, when it counts it
   *  (Instagram counts bytes, and characters in a public answer). */
  budgetOf?: (text: string) => TextBudget;
  /** Characters the field takes. */
  maxLength: number;
  /** Above the field: the mode of an Instagram answer, the quote. */
  header?: ReactNode;
  /** Bumped to bring the focus to the field. */
  focusRequest?: number;
  /** Sends the draft. It is cleared when this says so (`true`), so a refused
   *  answer to a comment can be fixed and tried again. */
  onSubmit: (content: ComposerContent) => boolean | Promise<boolean>;
}
export function useChatComposerController({
  channel,
  placeholder,
  text,
  onTextChange,
  isDisabled = false,
  isSendBlocked = false,
  isSending = false,
  canAttach = true,
  onChooseTemplate,
  onSchedule,
  budgetOf,
  maxLength,
  header,
  focusRequest = 0,
  onSubmit,
}: ChatComposerProps) {
  const { t } = useTranslation("conversations");
  const { t: ti } = useTranslation("instagram");
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  // Measure a non-interactive copy. Resizing the textarea itself to measure
  // each keystroke would interrupt the animation and reset its scroll position.
  const measureDraft = useCallback((node: HTMLDivElement | null) => {
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => {
      const height = entry?.contentRect.height;
      if (height && fieldRef.current)
        fieldRef.current.style.setProperty(
          "--draft-height",
          Math.ceil(height) + "px",
        );
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  const menu = useQuickTextSuggestions(fieldRef, text, onTextChange, maxLength);
  const noFileChange = useCallback(() => undefined, []);
  const upload = useChannelFile(null, channel, noFileChange);

  const message = text.trim();
  const budget = budgetOf ? budgetOf(text) : null;
  const hasFile = canAttach && upload.file !== null;
  const isUploading = hasFile && upload.media === null;
  const canSend =
    !isDisabled &&
    !isSendBlocked &&
    !isSending &&
    !isUploading &&
    !(budget?.isOver ?? false) &&
    (message !== "" || (hasFile && upload.media !== null));

  useEffect(() => {
    if (focusRequest > 0) fieldRef.current?.focus({ preventScroll: true });
  }, [focusRequest]);

  // The newest draft: an answer can take a moment, and what is typed meanwhile
  // is not what went.
  const textRef = useRef(text);
  useEffect(() => {
    textRef.current = text;
  }, [text]);

  const send = async () => {
    if (!canSend) return;
    const sentText = text;
    const shouldClear = await onSubmit({
      text: message,
      media: hasFile ? upload.media : null,
      localSrc: hasFile ? upload.src : null,
    });
    if (!shouldClear) return;
    if (textRef.current === sentText) onTextChange("");
    if (hasFile) upload.clear();
    fieldRef.current?.focus();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (menu.handleKey(event)) return;
    // Enter also confirms a word in some keyboards (IME): that is not a send.
    if (
      event.key !== "Enter" ||
      event.shiftKey ||
      event.nativeEvent.isComposing
    ) {
      return;
    }
    event.preventDefault();
    void send();
  };

  const insertEmoji = (emoji: string) => {
    const field = fieldRef.current;
    const start = field?.selectionStart ?? text.length;
    const end = field?.selectionEnd ?? text.length;
    if (text.length - (end - start) + emoji.length > maxLength) return;
    onTextChange(text.slice(0, start) + emoji + text.slice(end));
    const caret = start + emoji.length;
    requestAnimationFrame(() => field?.setSelectionRange(caret, caret));
  };
  return {
    channel,
    placeholder,
    text,
    onTextChange,
    isDisabled,
    isSending,
    canAttach,
    onChooseTemplate,
    onSchedule,
    maxLength,
    header,
    t,
    ti,
    menu,
    fieldRef,
    measureDraft,
    upload,
    budget,
    hasFile,
    canSend,
    send,
    handleKeyDown,
    insertEmoji,
  };
}
