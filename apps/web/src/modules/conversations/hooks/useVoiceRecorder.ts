import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useChannelFile } from "@/modules/messaging";
import { captureVoice, type VoiceCapture } from "../utils/voiceCapture";
import { MAX_VOICE_SECONDS } from "../utils/voiceEncoding";
import { voiceFile } from "../utils/voiceFile";
import type { ChatComposerProps } from "./useChatComposerController";

type Phase =
  | "permission"
  | "requesting"
  | "recording"
  | "paused"
  | "encoding"
  | "uploading"
  | "retry";
interface Session {
  controller: AbortController;
  capture?: VoiceCapture;
  file?: File;
}

const noChange = () => undefined;

export function useVoiceRecorder(
  { channel, onSubmit }: ChatComposerProps,
  enabled: boolean,
  focus: () => void,
) {
  const { t } = useTranslation("conversations");
  const session = useRef<Session | null>(null);
  const [phase, setPhase] = useState<Phase | null>(null);
  const [error, setError] = useState<string>();
  const upload = useChannelFile("audio", channel, noChange);
  const { clear } = upload;

  // Permission and decoding can finish after the chat has changed.
  const release = useCallback(() => {
    const current = session.current;
    session.current = null;
    current?.controller.abort();
    current?.capture?.discard();
  }, []);
  useLayoutEffect(() => {
    setPhase(null);
    return release;
  }, [channel, release]);

  const cancel = useCallback(() => {
    release();
    clear();
    setPhase(null);
    requestAnimationFrame(focus);
  }, [clear, release, focus]);

  useLayoutEffect(() => {
    if (!enabled && session.current) cancel();
    if (!enabled && phase === "permission") setPhase(null);
  }, [enabled, cancel, phase]);

  async function start(grantedTrack?: MediaStreamTrack) {
    if (!enabled || session.current) {
      grantedTrack?.stop();
      return;
    }
    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined" ||
      typeof AudioContext === "undefined" ||
      typeof OfflineAudioContext === "undefined"
    ) {
      grantedTrack?.stop();
      setPhase(null);
      setError(t("voice.unsupported"));
      return;
    }
    setError(undefined);
    const active: Session = { controller: new AbortController() };
    session.current = active;
    setPhase("requesting");
    const fail = (message: string) => {
      if (session.current !== active) return;
      cancel();
      setError(message);
    };
    let stream: MediaStream | undefined;
    try {
      // The browser's microphone control already granted an audio track.
      stream = grantedTrack
        ? new MediaStream([grantedTrack])
        : await navigator.mediaDevices.getUserMedia({
            audio: {
              channelCount: 1,
              echoCancellation: true,
              noiseSuppression: true,
            },
            video: false,
          });
      if (session.current !== active) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      active.capture = captureVoice(stream, () => fail(t("voice.interrupted")));
      setPhase("recording");
    } catch (reason) {
      if (stream) stream.getTracks().forEach((track) => track.stop());
      else grantedTrack?.stop();
      if (session.current !== active) return;
      if (reason instanceof DOMException && reason.name === "NotAllowedError") {
        release();
        setPhase("permission");
        return;
      }
      fail(t("voice.unavailable"));
    }
  }

  const toggle = useCallback(() => {
    const capture = session.current?.capture;
    if (!capture) return;
    if (phase === "recording") {
      capture.pause();
      setPhase("paused");
    } else if (phase === "paused" && capture.seconds() < MAX_VOICE_SECONDS) {
      capture.resume();
      setPhase("recording");
    }
  }, [phase]);

  async function finish() {
    const active = session.current;
    if (!active) return;
    if (phase === "retry" && active.file) {
      setPhase("uploading");
      upload.choose(active.file);
      return;
    }
    const capture = active.capture;
    if (!capture) return;
    active.capture = undefined;
    setPhase("encoding");
    try {
      const blob = await capture.finish();
      active.file = await voiceFile(blob, channel, active.controller.signal);
      if (session.current !== active) return;
      setPhase("uploading");
      upload.choose(active.file);
    } catch {
      if (session.current !== active) return;
      cancel();
      setError(t("voice.failed"));
    }
  }

  useEffect(() => {
    if (!enabled || phase !== "uploading" || !session.current) return;
    if (upload.error || (upload.media && upload.media.kind !== "audio")) {
      setPhase("retry");
    } else if (upload.media) {
      const content = { text: "", media: upload.media, localSrc: upload.src };
      cancel();
      void onSubmit(content);
    }
  }, [
    enabled,
    phase,
    upload.error,
    upload.media,
    upload.src,
    cancel,
    onSubmit,
  ]);

  return {
    phase,
    error,
    start: () => start(),
    startWithTrack: start,
    dismissPermission: () => setPhase(null),
    cancel,
    toggle,
    finish,
    session,
    progress: upload.progress,
  };
}
