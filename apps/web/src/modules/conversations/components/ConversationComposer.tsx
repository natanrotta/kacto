import { useFeature } from "@/core/access/FeatureContext";
import { Stack } from "@chakra-ui/react";

import {
  INSTAGRAM_TEXT_MAX_BYTES,
  CHAT_NOTE_MAX_LENGTH,
  OFFICIAL_TEXT_MAX,
} from "@kacto/shared-types";
import { ReplyChip } from "@/modules/conversations/components/ReplyChip";
import { Notice } from "@/design-system/feedback/Notice";

import { TemplatePicker } from "@/modules/templates";

import { messageBudget } from "@/modules/instagram";
import { ChatComposer } from "@/modules/conversations/components/ChatComposer";
import { ScheduleMessageModal } from "@/modules/conversations/components/ScheduleMessageModal";
import { ScheduledMessagesStrip } from "@/modules/conversations/components/ScheduledMessagesStrip";
import { ClosedWindowBar } from "@/modules/conversations/components/ClosedWindowBar";

import { useConversationComposerController } from "@/modules/conversations/hooks/useConversationComposerController";
import type { ConversationComposerProps } from "@/modules/conversations/hooks/useConversationComposerController";
export type { QuoteDraft } from "@/modules/conversations/hooks/useConversationComposerController";

/**
 * The bottom of a conversation. The composer stays mounted, so the draft and
 * its file outlive what blocks it for a while: an official number outside its
 * 24 h window offers only a model (a bar above the composer, announced), and
 * Instagram replies need an existing Direct conversation. A
 * comment or a mention is answered from its own message's menu, never here.
 * The clock schedules what is written for later ("Agendar mensagem"), and
 * what the chat already has scheduled is listed above the composer.
 */
export function ConversationComposer(props: ConversationComposerProps) {
  const {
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
    savingNote,
    scheduleDraft,
    setScheduleDraft,
    ownFocusRequest,
    isOfficial,
    isInstagram,
    isWindowOpen,
    queues,
    isBlocked,
    needsDirect,
    activeQuote,
    handleSubmit,
    dropQuote,
    handleKeyDown,
    handleTemplate,
  } = useConversationComposerController(props);

  const canSchedule = useFeature("SCHEDULED_MESSAGES");
  const notice = isBlocked ? (
    <Notice tone="warning">{t("composer.blocked")}</Notice>
  ) : queues ? (
    <Notice tone="info">{t("composer.queued")}</Notice>
  ) : null;

  const isOfficialClosed = isOfficial && !isWindowOpen;
  const bar = isOfficialClosed ? (
    <ClosedWindowBar
      actionLabel={isBlocked ? undefined : t("closed.chooseTemplate")}
      onAction={() => setIsPickerOpen(true)}
    >
      {t(
        messagingWindow.state === "never" ? "closed.never" : "closed.template",
      )}
    </ClosedWindowBar>
  ) : needsDirect ? (
    <Notice tone="info">
      {t(chat.hasPostMessages ? "closed.publicOnly" : "closed.instagramNever")}
    </Notice>
  ) : null;

  const placeholder = t(
    isInstagram
      ? "composer.placeholder.direct"
      : chat.isGroup
        ? "composer.placeholder.group"
        : "composer.placeholder.default",
  );

  const isComposerDisabled = isBlocked || isOfficialClosed || needsDirect;
  // Never fewer bytes than characters: the counter tells the rest.
  const maxLength = isInstagram ? INSTAGRAM_TEXT_MAX_BYTES : OFFICIAL_TEXT_MAX;
  // What was typed while the modal was open is not what was scheduled.
  const dropScheduledDraft = () =>
    setDraft((current) => (current === scheduleDraft ? "" : current));

  const header = activeQuote ? (
    <ReplyChip
      author={activeQuote.author}
      text={activeQuote.text}
      fromMe={activeQuote.fromMe}
      onCancel={dropQuote}
    />
  ) : null;

  return (
    <Stack
      gap="2"
      px="4"
      pt="2"
      pb="4"
      bg="chat.bg"
      flexShrink={0}
      onKeyDown={handleKeyDown}
    >
      {!noteMode && notice}
      {!noteMode && bar}
      {canSchedule && (
        <ScheduledMessagesStrip
          floating={props.floating}
          chatId={chat.id}
          maxLength={maxLength}
          isDisabled={isComposerDisabled}
        />
      )}
      <ChatComposer
        channel={device.type}
        placeholder={noteMode ? t("notes.placeholder") : placeholder}
        text={noteMode ? note : draft}
        onTextChange={noteMode ? setNote : setDraft}
        isDisabled={noteMode ? savingNote : isComposerDisabled}
        isSending={savingNote}
        canAttach={!noteMode}
        onToggleNote={toggleNote}
        noteMode={noteMode}
        onChooseTemplate={
          !noteMode && isOfficial ? () => setIsPickerOpen(true) : undefined
        }
        onSchedule={
          !noteMode && canSchedule ? () => setScheduleDraft(draft) : undefined
        }
        budgetOf={!noteMode && isInstagram ? messageBudget : undefined}
        maxLength={noteMode ? CHAT_NOTE_MAX_LENGTH : maxLength}
        header={noteMode ? null : header}
        focusRequest={focusRequest + ownFocusRequest}
        onSubmit={noteMode ? saveNote : handleSubmit}
      />
      {scheduleDraft !== null ? (
        <ScheduleMessageModal
          isOpen
          onClose={() => setScheduleDraft(null)}
          chatId={chat.id}
          initialBody={scheduleDraft}
          maxLength={maxLength}
          onScheduled={dropScheduledDraft}
        />
      ) : null}
      {isOfficial ? (
        <TemplatePicker
          deviceId={device.id}
          isOpen={isPickerOpen}
          onClose={() => setIsPickerOpen(false)}
          submitLabel={t("composer.sendTemplate")}
          onSubmit={handleTemplate}
        />
      ) : null}
    </Stack>
  );
}
