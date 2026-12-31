import { useUploadProgress } from "@/shared/hooks/useUploadProgress";
import { useCallback, useEffect, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { DeviceType } from "@kacto/shared-types";
import { repositories } from "@/core/di/repositories";
import { useErrorHandler } from "@/core/query/useErrorHandler";
import type {
  SandboxSendType,
  UploadOptions,
  UploadedMedia,
} from "@/modules/messaging/domain/entities/Message";
import {
  checkChannelFile,
  formatLimit,
  sendTypeOfFile,
} from "@/modules/messaging/utils/channelFile";

interface UploadArgs extends UploadOptions {
  file: File;
  mimeType: string;
}

function useUploadMedia() {
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: ({ file, mimeType, ...options }: UploadArgs) =>
      repositories.messaging.uploadMedia(file, mimeType, options),
    // It would keep the file in memory.
    gcTime: 0,
    onError: (error, { signal }) => {
      // Who cancelled it knows.
      if (!signal.aborted) handleError(error);
    },
  });
}

export interface ChannelFile {
  /** What was chosen, from the start of the upload. */
  file: { name: string; size: number; mimeType: string } | null;
  /** The chosen file in this browser, for the preview. Lives as long as
   *  whoever chose it, because what was sent keeps showing it. */
  src: string | null;
  /** From 0 to 1; `null` when nothing is being uploaded. */
  progress: number | null;
  /** Ready to be sent. */
  media: UploadedMedia | null;
  /** Why the channel does not take the file, or that its upload failed. */
  error: string | null;
  choose: (file: File) => void;
  /** Cancels the upload, or takes the file away. */
  clear: () => void;
}

/**
 * The file of one send. It is checked against what the channel takes for this
 * type (`CHANNEL_MEDIA`) before anything goes up, then uploaded once
 * (`POST /media`), so that a burst of the Sandbox sends it again without
 * another upload.
 *
 * @param type the type of the send; `null` sends the file as what it is (an
 *   image as an image), as the composer of a conversation does.
 * @param onChange called with the uploaded file, and with `null` when there is
 *   none any more. Must be stable.
 */
export function useChannelFile(
  type: SandboxSendType | null,
  channel: DeviceType,
  onChange: (media: UploadedMedia | null) => void,
): ChannelFile {
  const { t } = useTranslation("sandbox");
  const { mutate, reset } = useUploadMedia();
  const [file, setFile] = useState<ChannelFile["file"]>(null);
  const [src, setSrc] = useState<string | null>(null);
  const { progress, begin, stop } = useUploadProgress();
  const [media, setMedia] = useState<UploadedMedia | null>(null);
  const [error, setError] = useState<string | null>(null);

  const urlsRef = useRef<string[]>([]);
  const pending = useRef<string | null>(null);
  const revokePending = useCallback(() => {
    if (pending.current) URL.revokeObjectURL(pending.current);
    pending.current = null;
  }, []);

  // Nobody would use a file that arrives after this, nor see its preview.
  useEffect(
    () => () => {
      revokePending();
      urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      urlsRef.current = [];
    },
    [revokePending],
  );

  const clear = useCallback(() => {
    revokePending();
    reset();
    setFile(null);
    setSrc(null);
    stop();
    setMedia(null);
    setError(null);
    onChange(null);
  }, [reset, onChange, stop, revokePending]);

  const choose = useCallback(
    (chosen: File) => {
      clear();
      const kind = type ?? sendTypeOfFile(chosen, channel);
      const checked = kind
        ? checkChannelFile(chosen, kind, channel)
        : ({ problem: "type" } as const);
      if (checked.problem) {
        setError(
          t(`file.errors.${checked.problem}`, {
            max:
              checked.problem === "size" ? formatLimit(checked.maxBytes) : "",
          }),
        );
        return;
      }

      const controller = begin();
      const url = URL.createObjectURL(chosen);
      pending.current = url;
      setFile({
        name: chosen.name,
        size: chosen.size,
        mimeType: checked.mimeType,
      });
      setSrc(url);

      mutate(
        {
          file: chosen,
          mimeType: checked.mimeType,
          signal: controller.signal,
          onProgress: controller.onProgress,
        },
        {
          onSuccess: (uploaded) => {
            if (controller.signal.aborted) return;
            stop();
            pending.current = null;
            urlsRef.current.push(url);
            setMedia(uploaded);
            onChange(uploaded);
            reset();
          },
          onError: () => {
            if (controller.signal.aborted) return;
            revokePending();
            setFile(null);
            setSrc(null);
            stop();
            // The toast says why.
            setError(t("file.errors.failed"));
            reset();
          },
        },
      );
    },
    [
      begin,
      stop,
      clear,
      type,
      channel,
      mutate,
      reset,
      onChange,
      t,
      revokePending,
    ],
  );

  return { file, src, progress, media, error, choose, clear };
}
