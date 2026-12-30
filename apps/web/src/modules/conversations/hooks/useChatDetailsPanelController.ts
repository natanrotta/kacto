import { useServiceMutation } from "../application/mutations/useConversationsMutations";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { useNotify } from "@/shared/hooks/useNotify";
import { formatFullPhone } from "@/shared/utils/phone/phone";

import type { Device } from "@/modules/devices";
import {
  windowEndDay,
  windowTimeLeft,
  type MessagingWindow,
} from "@/modules/conversations/hooks/useMessagingWindow";

import { waitingTime } from "@/modules/conversations/utils/waitingTime";
import type { Chat } from "@/modules/conversations/domain/entities/Conversation";

/** How the person is reached: the number, or the Instagram `@`. */
function contactOf(chat: Chat): string | null {
  if (chat.username) return `@${chat.username}`;
  if (chat.phone) return formatFullPhone(chat.phone);
  return null;
}

export interface ChatDetailsPanelProps {
  chat: Chat;
  device: Pick<Device, "id" | "name" | "type">;
  /** `null` when the channel has none. */
  messagingWindow: MessagingWindow | null;
  /** The server's clock, to count the wait. */
  now: number;
  /** "Apagar conversa": asks first (the caller confirms). */
  onDeleteChat?: () => void;
}
export function useChatDetailsPanelController({
  chat,
  device,
  messagingWindow,
  now,
  onDeleteChat,
}: ChatDetailsPanelProps) {
  const { t, i18n } = useTranslation("conversations");
  const { t: tc } = useTranslation("common");
  const navigate = useNavigate();
  const service = useServiceMutation();
  const { showSuccess } = useNotify();
  const contact = contactOf(chat);
  const channel = tc(`deviceType.${chat.type}`);

  const windowValue = !messagingWindow
    ? t("details.notApplicable")
    : messagingWindow.state === "open"
      ? messagingWindow.source === "human"
        ? t("window.caption.human", {
            date: windowEndDay(messagingWindow.closesAt, i18n.language),
          })
        : t("details.windowLeft", {
            time: windowTimeLeft(messagingWindow.minutesLeft),
          })
      : t("window.closed");

  const facts = [
    {
      label: t("details.channel"),
      value: chat.isGroup ? t("details.channelGroup", { channel }) : channel,
    },
    { label: t("details.device"), value: device.name },
    ...(messagingWindow
      ? [{ label: t("details.window"), value: windowValue }]
      : []),
    {
      label: t("details.waiting"),
      value: chat.waitingSince
        ? t("details.waitingFor", {
            time: waitingTime(chat.waitingSince, now, t),
          })
        : t("details.notWaiting"),
    },
  ];

  const handleCopy = async () => {
    if (!contact) return;
    try {
      await navigator.clipboard.writeText(contact);
      showSuccess(t("details.copied"));
    } catch {
      // Clipboard unavailable (an insecure origin): nothing to surface, as
      // `CopyButton` does.
    }
  };
  return {
    service,
    chat,
    device,
    onDeleteChat,
    t,
    navigate,
    contact,
    channel,
    facts,
    handleCopy,
  };
}
