import { AgentBanner } from "@/entities/assignees/AgentBanner";
import { useDealAgentBannerController } from "@/modules/pipeline/hooks/useDealAgentBannerController";
import type { DealAgentBannerProps } from "@/modules/pipeline/hooks/useDealAgentBannerController";

/**
 * Under the deal's fields while an agent holds it: who it is, and "Assumir",
 * which hands the deal to the user at once, apart from the modal's own save.
 * When the agent asked for a person, it says so, with the agent's reason.
 * Nothing is drawn for a deal with a person or with nobody that no agent
 * passed on.
 */
export function DealAgentBanner(props: DealAgentBannerProps) {
  const { t, assign, isSaving, handoff, agent } =
    useDealAgentBannerController(props);

  if (!agent) return null;

  return (
    <AgentBanner
      variant="card"
      agent={agent}
      title={t(
        handoff ? "deals.assignee.handedOff" : "deals.assignee.attending",
        { name: agent.name },
      )}
      description={
        handoff
          ? (handoff.reason ?? t("deals.assignee.handedOffHint"))
          : t("deals.assignee.attendingHint")
      }
      actionLabel={t("deals.assignee.takeOver")}
      onAction={() => assign({ type: "user" })}
      isBusy={isSaving}
      dataCy="pipeline-deal-agent-banner"
      actionDataCy="pipeline-deal-take-over"
    />
  );
}
