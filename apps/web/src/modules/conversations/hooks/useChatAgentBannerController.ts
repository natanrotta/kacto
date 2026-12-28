import { useTranslation } from "react-i18next";
import { useOpenHandoffQuery } from "@/modules/ai-actions";

import { useChatAssignee } from "@/modules/conversations/application/mutations/useChatAssignee";
import type { Chat } from "@/modules/conversations/domain/entities/Conversation";

export interface ChatAgentBannerProps {
  chat: Pick<Chat, "id" | "assignee">;
}
export function useChatAgentBannerController({ chat }: ChatAgentBannerProps) {
  const { t } = useTranslation("conversations");
  const { assign, isSaving } = useChatAssignee(chat.id);
  const handoff = useOpenHandoffQuery({ chatId: chat.id });
  const { assignee } = chat;
  const agent =
    handoff?.agent ?? (assignee?.type === "agent" ? assignee : null);
  return { t, assign, isSaving, handoff, agent };
}
