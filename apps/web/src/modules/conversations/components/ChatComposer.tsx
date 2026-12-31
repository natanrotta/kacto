import { Tooltip } from "@/design-system/primitives/tooltip";
import { QuickTextSuggestions } from "./QuickTextSuggestions";
import {
  Box,
  chakra,
  Flex,
  Icon,
  IconButton,
  Progress,
} from "@chakra-ui/react";

import {
  FiArrowUp,
  FiMic,
  FiCheck,
  FiLock,
  FiClock,
  FiFileText,
  FiPaperclip,
  LuStickyNote,
  FiX,
} from "@/design-system/foundations/icons";
import { TextAreaField } from "@/design-system/forms/TextAreaField";
import { EmojiPicker } from "@/design-system/media/EmojiPicker";
import { AttachmentModal } from "./AttachmentModal";
import { useCallback, useRef, useState } from "react";
import { MicrophonePermission } from "./MicrophonePermission";
import { VoiceRecorder } from "./VoiceRecorder";
import { useVoiceRecorder } from "../hooks/useVoiceRecorder";

import { useChatComposerController } from "@/modules/conversations/hooks/useChatComposerController";
import type { ChatComposerProps } from "@/modules/conversations/hooks/useChatComposerController";

/**
 * The composer of a conversation (`.composer`): a field that grows with what
 * is written, up to a limit, then scrolls. Enter sends and Shift+Enter breaks
 * the line (Enter that confirms a word of an IME is neither). Below it: a file,
 * an emoji, a model on official numbers, the clock that schedules a message,
 * the hint, and the send button.
 */
export function ChatComposer(props: ChatComposerProps) {
  const [attaching, setAttaching] = useState(false);
  const {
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
  } = useChatComposerController(props);
  const showMic =
    canAttach &&
    !props.noteMode &&
    !text &&
    !hasFile &&
    !isDisabled &&
    !props.isSendBlocked;
  const focus = useCallback(
    () => fieldRef.current?.focus({ preventScroll: true }),
    [fieldRef],
  );
  const recordRef = useRef<HTMLButtonElement>(null);
  const voice = useVoiceRecorder(props, showMic && !isSending, focus);
  const action = t(
    showMic ? "voice.record" : props.noteMode ? "notes.save" : "composer.send",
  );
  if (voice.phase && voice.phase !== "permission") {
    return (
      <Box
        borderRadius="xl"
        bg="bg.panel"
        borderWidth="1px"
        data-cy="chat-composer"
      >
        {header}
        <VoiceRecorder voice={voice} />
      </Box>
    );
  }

  return (
    <Box
      borderRadius="xl"
      bg={props.noteMode ? "status.warning.bg" : "bg.panel"}
      color={props.noteMode ? "chat.text" : undefined}
      boxShadow="0 0 0 1px {colors.border.default}, {shadows.xs}"
      transition="box-shadow 0.2s"
      _focusWithin={{
        boxShadow: "0 0 0 1px {colors.border.focus}, {shadows.xs}",
      }}
      _motionReduce={{ transition: "none" }}
      position="relative"
      data-cy="chat-composer"
    >
      {voice.phase === "permission" && showMic && (
        <MicrophonePermission
          onClose={voice.dismissPermission}
          onRetry={voice.start}
          onGranted={voice.startWithTrack}
          finalFocusEl={() => recordRef.current}
        />
      )}
      {voice.error && showMic && (
        <Box px="3.5" pt="2" fontSize="xs" role="alert" color="status.error.fg">
          {voice.error}
        </Box>
      )}
      <QuickTextSuggestions menu={menu} />
      {props.noteMode && (
        <Flex
          px="3.5"
          pt="2"
          gap="2"
          fontSize="xs"
          align="center"
          color="status.warning.fg"
        >
          <Icon>
            <FiLock />
          </Icon>
          <strong>{t("notes.title")}</strong>
          {t("notes.private")}
        </Flex>
      )}
      {header}
      {!props.noteMode && (hasFile || upload.error) ? (
        <Flex
          align="center"
          gap="2"
          mx="2.5"
          mt="2.5"
          px="2.5"
          py="1.5"
          borderRadius="md"
          bg="bg.muted"
          fontSize="xs"
          data-cy="composer-file"
        >
          {upload.file ? (
            <>
              <Icon boxSize="3.5" color="text.muted" aria-hidden>
                <FiFileText />
              </Icon>
              <chakra.span flex="1" minW={0} truncate color="text.primary">
                {upload.file.name}
              </chakra.span>
              {upload.progress !== null ? (
                <Progress.Root
                  value={Math.round(upload.progress * 100)}
                  size="xs"
                  w="16"
                  aria-label={t("composer.uploading")}
                >
                  <Progress.Track>
                    <Progress.Range />
                  </Progress.Track>
                </Progress.Root>
              ) : null}
              <Tooltip
                content={t("composer.removeFile")}
                positioning={{ placement: "top" }}
                openDelay={350}
              >
                <IconButton
                  variant={"quiet" as "ghost"}
                  size="2xs"
                  aria-label={t("composer.removeFile")}
                  onClick={upload.clear}
                >
                  <Icon>
                    <FiX />
                  </Icon>
                </IconButton>
              </Tooltip>
            </>
          ) : (
            <chakra.span role="alert" color="status.error.fg">
              {upload.error}
            </chakra.span>
          )}
        </Flex>
      ) : null}
      <Box position="relative">
        <Box
          ref={measureDraft}
          aria-hidden="true"
          position="absolute"
          insetInline="0"
          top="0"
          visibility="hidden"
          pointerEvents="none"
          whiteSpace="pre-wrap"
          overflowWrap="anywhere"
          overflow="hidden"
          maxH="300px"
          minH={text ? { base: "3lh", md: "4lh" } : "1lh"}
          px="3.5"
          fontSize={{ base: "16px", md: "md" }}
          lineHeight="1.5"
        >
          {text}
          {"\u200b"}
        </Box>
        <TextAreaField
          ref={fieldRef}
          aria-label={t(props.noteMode ? "notes.title" : "composer.label")}
          placeholder={placeholder}
          value={text}
          onChange={(value) => {
            menu.track(value);
            onTextChange(value);
          }}
          onSelect={(e) => {
            if (menu.active) menu.track(e.currentTarget.value);
          }}
          onBlur={menu.dismiss}
          aria-autocomplete="list"
          aria-controls={menu.active ? menu.id : undefined}
          aria-activedescendant={
            menu.active && menu.items.length
              ? menu.id + "-" + menu.selected
              : undefined
          }
          onKeyDown={handleKeyDown}
          rows={1}
          h="calc(var(--draft-height, 1lh) + 1.125rem)"
          minH="0"
          maxH="min(300px, 35dvh)"
          transition="height 160ms ease-out"
          _motionReduce={{ transition: "none" }}
          overflowY="auto"
          resize="none"
          maxLength={maxLength}
          disabled={isDisabled}
          border="0"
          bg="transparent"
          px="3.5"
          pt="3"
          pb="1.5"
          fontSize={{ base: "16px", md: "md" }}
          lineHeight="1.5"
          _focusVisible={{ outline: "none", boxShadow: "none" }}
          data-cy="composer-field"
        />
      </Box>
      <Flex align="center" gap="0.5" ps="2" pe="1.5" pt="1" pb="1.5">
        {canAttach ? (
          <>
            <Tooltip
              content={t("composer.attach")}
              positioning={{ placement: "top" }}
              openDelay={350}
            >
              <IconButton
                variant={"quiet" as "ghost"}
                size="xs"
                aria-label={t("composer.attach")}
                disabled={isDisabled || isSending}
                data-cy="composer-attach"
                onClick={() => setAttaching(true)}
              >
                <Icon boxSize="4">
                  <FiPaperclip />
                </Icon>
              </IconButton>
            </Tooltip>
            {attaching && !isDisabled && (
              <AttachmentModal
                channel={channel}
                onClose={() => setAttaching(false)}
                onAttach={(file) => {
                  setAttaching(false);
                  upload.choose(file);
                  fieldRef.current?.focus({ preventScroll: true });
                }}
              />
            )}
          </>
        ) : null}
        <EmojiPicker
          full
          label={t("composer.emoji")}
          onSelect={insertEmoji}
          finalFocusRef={fieldRef}
          isDisabled={isDisabled}
        />
        {props.onToggleNote && (
          <Tooltip
            content={t(props.noteMode ? "notes.back" : "notes.new")}
            positioning={{ placement: "top" }}
            openDelay={350}
          >
            <IconButton
              size="xs"
              variant={props.noteMode ? "subtle" : "ghost"}
              aria-pressed={!!props.noteMode}
              disabled={isSending}

              aria-label={t(props.noteMode ? "notes.back" : "notes.new")}
              onClick={props.onToggleNote}
              data-cy="composer-note"
            >
              <Icon boxSize="4">
                <LuStickyNote />
              </Icon>
            </IconButton>
          </Tooltip>
        )}
        {onSchedule ? (
          <Tooltip
            content={t("composer.schedule")}
            positioning={{ placement: "top" }}
            openDelay={350}
          >
            <IconButton
              variant={"quiet" as "ghost"}
              size="xs"
              aria-label={t("composer.schedule")}
              disabled={isDisabled}
              onClick={onSchedule}
              data-cy="composer-schedule"
            >
              <Icon boxSize="4">
                <FiClock />
              </Icon>
            </IconButton>
          </Tooltip>
        ) : null}
        {onChooseTemplate ? (
          <Tooltip
            content={t("composer.templates")}
            positioning={{ placement: "top" }}
            openDelay={350}
          >
            <IconButton
              variant={"quiet" as "ghost"}
              size="xs"
              aria-label={t("composer.templates")}
              disabled={isDisabled}
              onClick={onChooseTemplate}
              data-cy="composer-templates"
            >
              <Icon boxSize="4">
                <FiFileText />
              </Icon>
            </IconButton>
          </Tooltip>
        ) : null}
        <chakra.span flex="1" />
        {budget ? (
          <chakra.span
            textStyle="numeric"
            fontSize="2xs"
            me="2"
            color={budget.isOver ? "status.error.fg" : "text.muted"}
            aria-live="polite"
            data-cy="composer-budget"
          >
            {ti(`counter.${budget.unit}`, {
              used: budget.used,
              max: budget.max,
            })}
          </chakra.span>
        ) : null}
        <chakra.span
          display={{ base: "none", md: "inline" }}
          fontSize="xs"
          color="text.muted"
          me="2"
        >
          {t(props.noteMode ? "notes.hint" : "composer.hint")}
        </chakra.span>
        <Tooltip
          content={action}
          positioning={{ placement: "top" }}
          openDelay={350}
        >
          <IconButton
            ref={recordRef}
            size="sm"
            variant="solid"
            borderRadius="full"
            bg="bg.brand.solid"
            _hover={{ bg: "bg.brand.solid-hover" }}
            _disabled={{
              bg: "bg.brand.solid",
              opacity: 0.58,
              cursor: "not-allowed",
            }}
            aria-label={action}

            disabled={showMic ? isSending : !canSend}
            loading={isSending}
            onClick={showMic ? voice.start : send}
            data-cy={showMic ? "composer-record" : "composer-send"}
          >
            <Icon boxSize="18px">
              {showMic ? (
                <FiMic />
              ) : props.noteMode ? (
                <FiCheck />
              ) : (
                <FiArrowUp />
              )}
            </Icon>
          </IconButton>
        </Tooltip>
      </Flex>
      {budget?.isOver ? (
        <chakra.span
          display="block"
          px="3.5"
          pb="2"
          fontSize="xs"
          color="status.error.fg"
        >
          {ti(`tooLong.${budget.unit}`, { max: budget.max })}
        </chakra.span>
      ) : null}
    </Box>
  );
}
