import { useEffect, useState } from "react";
import { Box, Flex, Icon, IconButton, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import {
  FiMic,
  FiPause,
  FiRefreshCw,
  FiSend,
  FiTrash2,
} from "@/design-system/foundations/icons";
import { LoadingIndicator } from "@/design-system/feedback/LoadingIndicator";
import { Tooltip } from "@/design-system/primitives/tooltip";
import { formatDuration } from "@/entities/chat/bubbleKind";
import type { useVoiceRecorder } from "../hooks/useVoiceRecorder";
import { MAX_VOICE_SECONDS } from "../utils/voiceEncoding";

export function VoiceRecorder({
  voice,
}: {
  voice: ReturnType<typeof useVoiceRecorder>;
}) {
  const { t } = useTranslation("conversations");
  const { phase, toggle, session } = voice;
  const [seconds, setSeconds] = useState(0);
  const [levels, setLevels] = useState<number[]>(() => Array(48).fill(0));
  const recording = phase === "recording";
  const active = recording || phase === "paused";
  const retry = phase === "retry";
  const limit = seconds >= MAX_VOICE_SECONDS;

  useEffect(() => {
    if (!recording) return;
    const timer = window.setInterval(() => {
      const capture = session.current?.capture;
      if (!capture) return;
      const elapsed = capture.seconds();
      setSeconds(elapsed);
      const level = capture.level();
      setLevels((previous) => [...previous.slice(1), level]);
      if (elapsed >= MAX_VOICE_SECONDS) toggle();
    }, 100);
    return () => window.clearInterval(timer);
  }, [recording, session, toggle]);

  const toggleLabel = t(recording ? "voice.pause" : "voice.resume");
  const sendLabel = t(retry ? "voice.retry" : "voice.send");
  return (
    <Flex
      gap="2"
      p="3"
      minH="20"
      align="center"
      justify="end"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          voice.cancel();
        }
      }}
    >
      <Tooltip content={t("voice.discard")} positioning={{ placement: "top" }}>
        <IconButton
          autoFocus
          size="sm"
          variant="ghost"
          rounded="full"
          color="text.muted"
          aria-label={t("voice.discard")}
          onClick={voice.cancel}
          data-cy="voice-discard"
        >
          <Icon>
            <FiTrash2 />
          </Icon>
        </IconButton>
      </Tooltip>
      {active ? (
        <>
          <Box
            rounded="full"
            boxSize="2"
            bg={recording ? "status.error.fg" : "text.muted"}
          />
          <Text role="timer" textStyle="numeric" fontSize="sm">
            {formatDuration(Math.floor(seconds))}
          </Text>
          {limit ? (
            <Text role="status" fontSize="xs" color="text.muted">
              {t("voice.limit")}
            </Text>
          ) : (
            <Flex
              align="center"
              justify="end"
              gap="0.5"
              maxW="60"
              minW="0"
              flex="1"
              overflow="hidden"
              aria-hidden
              color={recording ? "text.brand" : "text.muted"}
              _motionReduce={{ "& > *": { height: "1", opacity: 0.5 } }}
            >
              {levels.map((level, index) => (
                <Box
                  key={index}
                  flexShrink={0}
                  rounded="full"
                  w="0.5"
                  height={`${Math.round(3 + level * 24)}px`}
                  bg="currentColor"
                  opacity={level ? 1 : 0.35}
                />
              ))}
            </Flex>
          )}
          {!limit && (
            <Tooltip content={toggleLabel} positioning={{ placement: "top" }}>
              <IconButton
                size="sm"
                rounded="full"
                variant="ghost"
                color="status.error.fg"
                aria-label={toggleLabel}
                onClick={toggle}
                data-cy="voice-toggle"
              >
                <Icon>{recording ? <FiPause /> : <FiMic />}</Icon>
              </IconButton>
            </Tooltip>
          )}
        </>
      ) : (
        <Flex
          gap="2"
          align="center"
          role="status"
          color={retry ? "status.error.fg" : "text.muted"}
          fontSize="sm"
        >
          {!retry && <LoadingIndicator size="sm" decorative />}
          {t(
            phase === "requesting"
              ? "voice.requesting"
              : phase === "encoding"
                ? "voice.encoding"
                : retry
                  ? "voice.uploadFailed"
                  : "composer.uploading",
          )}
          {phase === "uploading" &&
            voice.progress !== null &&
            Math.round(voice.progress * 100) + "%"}
        </Flex>
      )}
      {(active || retry) && (
        <Tooltip content={sendLabel} positioning={{ placement: "top" }}>
          <IconButton
            size="sm"
            variant="solid"
            rounded="full"
            bg="bg.brand.solid"
            _hover={{ bg: "bg.brand.solid-hover" }}
            aria-label={sendLabel}
            disabled={!retry && seconds < 0.5}
            onClick={voice.finish}
            data-cy="voice-send"
          >
            <Icon>{retry ? <FiRefreshCw /> : <FiSend />}</Icon>
          </IconButton>
        </Tooltip>
      )}
    </Flex>
  );
}
