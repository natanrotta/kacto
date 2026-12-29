import { type DeviceType } from "@kacto/shared-types";

import type { BubbleQuoteData } from "@/entities/chat/BubbleQuote";
import { messageText } from "@/modules/conversations/utils/messageText";
import type { TimelineEntry } from "@/modules/conversations/utils/timeline";

type Translate = (key: string, options?: Record<string, string>) => string;

/** Who answered whom, as Instagram says it above the bubble ("Você
 *  respondeu a Ana"). `quotedFromMe` is null when the quoted message is not
 *  loaded. */
function instagramQuoteLabel(
  fromMe: boolean,
  quotedFromMe: boolean | null,
  peerName: string,
  t: Translate,
): string {
  const name = { name: peerName };
  if (quotedFromMe === null) {
    return fromMe ? t("quoteInstagram.you") : t("quoteInstagram.them", name);
  }
  if (fromMe) {
    return quotedFromMe
      ? t("quoteInstagram.youToYou")
      : t("quoteInstagram.youToThem", name);
  }
  return quotedFromMe
    ? t("quoteInstagram.themToYou", name)
    : t("quoteInstagram.themToThem", name);
}

/** The line a quote shows of the message it answers. */
export function quoteOf(
  entry: TimelineEntry,
  channel: DeviceType,
  peerName: string,
  t: Translate,
  tc: Translate,
  onOpen: (() => void) | undefined,
): BubbleQuoteData | undefined {
  const { quoted } = entry;
  if (quoted === undefined) return undefined;
  const label =
    channel === "INSTAGRAM"
      ? instagramQuoteLabel(
          entry.message.fromMe,
          quoted ? quoted.message.fromMe : null,
          peerName,
          t,
        )
      : undefined;
  if (quoted === null) {
    return { text: tc("chat.quoteMissing"), fromMe: false, label };
  }
  const { message } = quoted;
  const text = message.deletedAt
    ? tc("chat.deleted")
    : (messageText(message, t, channel) ?? t(`type.${message.type}`));
  return {
    author: message.senderName,
    text,
    fromMe: message.fromMe,
    onOpen,
    label,
  };
}
