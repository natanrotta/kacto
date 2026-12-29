import { AgentBanner } from "@/entities/assignees/AgentBanner";

import { useChatAgentBannerController } from "@/modules/conversations/hooks/useChatAgentBannerController";
import type { ChatAgentBannerProps } from "@/modules/conversations/hooks/useChatAgentBannerController";

/**
 * Above the composer while an agent answers the chat: who it is, and "Assumir
 * agora", which hands the chat to the user. Writing a message does the same
 * on the server. When the agent asked for a person, it says so, with the
 * agent's reason. Nothing is drawn for a chat with a person or with nobody
 * that no agent passed on.
 */
export function ChatAgentBanner(props: ChatAgentBannerProps) {
  const { t, assign, isSaving, handoff, agent } =
    useChatAgentBannerController(props);

  if (!agent) return null;

  return (
    <AgentBanner
      agent={agent}
      title={t(handoff ? "assignee.handedOff" : "assignee.attending", {
        name: agent.name,
      })}
      description={
        handoff
          ? (handoff.reason ?? t("assignee.handedOffHint"))
          : t("assignee.attendingHint")
      }
      actionLabel={t("assignee.takeOver")}
      onAction={() => assign({ type: "user" })}
      isBusy={isSaving}
      dataCy="chat-agent-banner"
      actionDataCy="chat-take-over"
    />
  );
}
