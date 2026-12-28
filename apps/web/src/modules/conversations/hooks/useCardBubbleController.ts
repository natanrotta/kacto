import { type ReactNode } from "react";

import { type DeviceType } from "@pingo/shared-types";

import type { BubbleQuoteData } from "@/entities/chat/BubbleQuote";

import { usePostPreviewQuery, type PreviewSource } from "@/modules/instagram";

import type { TimelineEntry } from "@/modules/conversations/utils/timeline";
import type { ChatMessage } from "@/modules/conversations/domain/entities/Conversation";

/** The picture of what a card is about: a shared post or a story comes with
 *  the message, the post of a comment or a mention is asked to Meta. Never
 *  for our own answers. */
function previewSourceOf(message: ChatMessage): PreviewSource | null {
  const post = message.content?.instagram?.post;
  if (message.type === "share" || post?.interactionId === undefined) {
    return message.content?.media
      ? { kind: "message", messageId: message.id }
      : null;
  }
  if (message.fromMe || !post.mediaId) return null;
  return { kind: "post", mediaId: post.mediaId };
}

export interface BubbleProps {
  entry: TimelineEntry;
  channel: DeviceType;
  quote: BubbleQuoteData | undefined;
  errorText: string | undefined;
  onRetry: (() => void) | undefined;
  toolbar: ReactNode;
}
export function useCardBubbleController({
  deviceId,
  ...props
}: BubbleProps & { deviceId: string }) {
  const preview = usePostPreviewQuery(
    deviceId,
    previewSourceOf(props.entry.message),
  );
  const { message } = props.entry;
  return { props, preview, message };
}
