import { AssigneeMenu } from "@/entities/assignees/AssigneeMenu";

import { useChatAssigneeMenuController } from "@/modules/conversations/hooks/useChatAssigneeMenuController";
import type { ChatAssigneeMenuProps } from "@/modules/conversations/hooks/useChatAssigneeMenuController";

/** Who answers the open chat, in its header: the user, an active agent or
 *  nobody. A choice is saved at once. */
export function ChatAssigneeMenu(props: ChatAssigneeMenuProps) {
  const {
    sessionUserId,
    chat,
    setOpen,
    agents,
    assign,
    isSaving,
    userAvatarRef,
  } = useChatAssigneeMenuController(props);

  return (
    <AssigneeMenu
      onOpenChange={setOpen}
      value={chat.assignee}
      agents={agents}
      sessionUserId={sessionUserId}
      userAvatarRef={userAvatarRef}
      onChange={assign}
      isBusy={isSaving}
      dataCy="chat-assignee"
    />
  );
}
