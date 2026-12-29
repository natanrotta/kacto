import { useState } from "react";
import { useDisclosure } from "@chakra-ui/react";
import type { MediaStatus, StoredMedia } from "@kacto/shared-types";
import { useReducedMotion } from "@/design-system/motion";
import { useTranslation } from "react-i18next";

import { formatDuration, safeMediaSrc } from "@/entities/chat/bubbleKind";
import { useMediaLoad } from "@/design-system/media/useMediaLoad";

export interface BubbleMediaProps {
  kind: "image" | "video" | "gif";
  media?: StoredMedia;
  /** The file, when the caller has it (`GET /media/:id`). Without it the
   *  bubble keeps the picture's place with a quiet tile. */
  src?: string;
  /** Where the API has the file (`MessageMediaDTO.status`). */
  status?: MediaStatus;
  /** The caption, or a name for the picture. */
  alt?: string;
}
export function useBubbleMedia({
  kind,
  media,
  src: rawSrc,
  status,
  alt,
}: BubbleMediaProps) {
  const { t } = useTranslation("common");
  const isReduced = useReducedMotion();
  const [isGifRevealed, setIsGifRevealed] = useState(false);
  const viewer = useDisclosure();
  const src = status === "unavailable" ? undefined : safeMediaSrc(rawSrc);
  const load = useMediaLoad(src, status);
  const duration = formatDuration(media?.seconds);
  const typeLabel = t(
    kind === "image"
      ? "chat.image"
      : kind === "gif"
        ? "chat.gif"
        : "chat.video",
  );
  const label = alt || typeLabel;
  const isVideoFile =
    kind === "video" ||
    (kind === "gif" && !media?.mimeType?.startsWith("image/"));
  return {
    kind,
    media,
    alt,
    t,
    isReduced,
    isGifRevealed,
    setIsGifRevealed,
    viewer,
    src,
    load,
    duration,
    typeLabel,
    label,
    isVideoFile,
  };
}
