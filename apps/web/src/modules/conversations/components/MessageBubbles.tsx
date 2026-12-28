import { apiUrl } from "@/core/http/apiUrl";
import { ChatBubble } from "@/entities/chat/ChatBubble";

import type { ChatMessage } from "@/modules/conversations/domain/entities/Conversation";
import { useCardBubbleController } from "@/modules/conversations/hooks/useCardBubbleController";
import type { BubbleProps } from "@/modules/conversations/hooks/useCardBubbleController";

/** The file of a stored message. The API serves it whatever its status but
 *  `unavailable`: one not copied yet (or whose copy gave up) is read live
 *  from the channel. */
function storedSrc(message: ChatMessage): string | undefined {
  const { media } = message;
  if (!media || media.status === "unavailable") return undefined;
  return apiUrl(`/media/${encodeURIComponent(media.id)}`);
}

export function PlainBubble({
  entry,
  channel,
  quote,
  errorText,
  onRetry,
  toolbar,
}: BubbleProps) {
  const { message, send } = entry;
  return (
    <ChatBubble
      message={message}
      channel={channel}
      isFirst={entry.isFirst}
      showAuthor={entry.showAuthor}
      quote={quote}
      mediaSrc={send ? (send.localSrc ?? undefined) : storedSrc(message)}
      mediaStatus={send ? undefined : message.media?.status}
      errorText={errorText}
      onRetry={onRetry}
      toolbar={toolbar}
    />
  );
}

/** A card of Instagram, with the picture of its post read apart. */
export function CardBubble(props: BubbleProps & { deviceId: string }) {
  const { preview, message } = useCardBubbleController(props);

  return (
    <ChatBubble
      message={message}
      channel={props.channel}
      isFirst={props.entry.isFirst}
      showAuthor={props.entry.showAuthor}
      quote={props.quote}
      mediaSrc={storedSrc(message)}
      mediaStatus={message.media?.status}
      previewSrc={preview.url ?? undefined}
      errorText={props.errorText}
      onRetry={props.onRetry}
      toolbar={props.toolbar}
    />
  );
}
