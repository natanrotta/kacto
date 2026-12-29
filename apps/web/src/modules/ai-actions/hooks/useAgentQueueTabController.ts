import { useCallback, useMemo, useState } from "react";

import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";
import { useAgentWorksInfiniteQuery } from "@/modules/ai-actions/application/queries/useAgentWorks";
import { useResendAgentWorkMutation } from "@/modules/ai-actions/application/mutations/useAgentWorksMutations";
import type { Agent } from "@/modules/ai-actions/domain/entities/Agent";

import { useAgentsListQuery } from "@/modules/ai-actions/application/queries/useAgents";
import { useUpdateAgentMutation } from "@/modules/ai-actions/application/mutations/useAgentsMutations";

export interface AgentQueueTabProps {
  agent: Agent;
}
export function useAgentQueueTabController({ agent }: AgentQueueTabProps) {
  const { t } = useTranslation("aiActions");
  const { showSuccess } = useNotify();
  // The modal holds the agent it opened with; Kacto CRM can pause it meanwhile.
  const { data: agents } = useAgentsListQuery({ watchQueue: true });
  const { active, queuePaused } =
    agents?.find(({ id }) => id === agent.id) ?? agent;
  const works = useAgentWorksInfiniteQuery(agent.id);
  const resend = useResendAgentWorkMutation(agent.id);
  const updateAgent = useUpdateAgentMutation();
  const [isPausing, setIsPausing] = useState(false);
  const rows = useMemo(
    () => works.data?.pages.flatMap((page) => page.items) ?? [],
    [works.data],
  );

  const setPaused = (isPaused: boolean) =>
    updateAgent.mutate(
      { id: agent.id, input: { queuePaused: isPaused } },
      {
        onSuccess: () => {
          setIsPausing(false);
          showSuccess(
            t(isPaused ? "agent.queue.stopped" : "agent.queue.resumed"),
          );
          void works.refetch();
        },
      },
    );
  const closePause = useCallback(() => setIsPausing(false), []);
  const { mutate: sendAgain } = resend;
  const handleResend = useCallback(
    (workId: string) =>
      sendAgain(workId, {
        onSuccess: () => showSuccess(t("agent.queue.resent")),
      }),
    [sendAgain, showSuccess, t],
  );
  return {
    agent,
    t,
    active,
    queuePaused,
    works,
    resend,
    updateAgent,
    isPausing,
    setIsPausing,
    rows,
    setPaused,
    closePause,
    handleResend,
  };
}
