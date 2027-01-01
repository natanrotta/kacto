import { useMemo, useState } from "react";

import { useAgentsListQuery } from "@/modules/ai-actions";
import { useFeature } from "@/core/access/FeatureContext";
import { useSessionUserId, useUserAvatarRef } from "@/modules/auth";
import { useChatAssignee } from "@/modules/conversations/application/mutations/useChatAssignee";
import type { Chat } from "@/modules/conversations/domain/entities/Conversation";

export interface ChatAssigneeMenuProps {
  chat: Pick<Chat, "id" | "assignee">;
}
export function useChatAssigneeMenuController({ chat }: ChatAssigneeMenuProps) {
  const [open, setOpen] = useState(false);
  const canListAgents = useFeature("AI_ACTIONS");
  const { data } = useAgentsListQuery({ enabled: open && canListAgents });
  // A chat goes to an active agent only.
  const agents = useMemo(
    () => (canListAgents ? (data ?? []).filter((agent) => agent.active) : []),
    [canListAgents, data],
  );
  const { assign, isSaving } = useChatAssignee(chat.id);
  const userAvatarRef = useUserAvatarRef();
  return {
    sessionUserId: useSessionUserId(),
    chat,
    setOpen,
    agents,
    assign,
    isSaving,
    userAvatarRef,
  };
}
