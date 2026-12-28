import { useMemo, useState } from "react";

import { useAgentsListQuery } from "@/modules/ai-actions";
import { useUserAvatarRef } from "@/modules/auth";
import { useChatAssignee } from "@/modules/conversations/application/mutations/useChatAssignee";
import type { Chat } from "@/modules/conversations/domain/entities/Conversation";

export interface ChatAssigneeMenuProps {
  chat: Pick<Chat, "id" | "assignee">;
}
export function useChatAssigneeMenuController({ chat }: ChatAssigneeMenuProps) {
  const [open, setOpen] = useState(false);
  const { data } = useAgentsListQuery({ enabled: open });
  // A chat goes to an active agent only.
  const agents = useMemo(
    () => (data ?? []).filter((agent) => agent.active),
    [data],
  );
  const { assign, isSaving } = useChatAssignee(chat.id);
  const userAvatarRef = useUserAvatarRef();
  return { chat, setOpen, agents, assign, isSaving, userAvatarRef };
}
