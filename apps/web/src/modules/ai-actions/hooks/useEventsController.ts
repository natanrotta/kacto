import { useTranslation } from "react-i18next";

import { useWorkEventsInfiniteQuery } from "@/modules/ai-actions/application/queries/useAgentWorks";
import type { AgentWork } from "@/modules/ai-actions/domain/entities/Agent";

type Work = Pick<AgentWork, "id" | "subject"> & Partial<AgentWork>;

export interface TraceProps {
  agentId: string;
  work: Work;
}
export function useEventsController({ agentId, work }: TraceProps) {
  const { t } = useTranslation("aiActions");
  const query = useWorkEventsInfiniteQuery(agentId, work.id);
  const events = query.data?.pages.flatMap((page) => page.events);
  return { t, query, events };
}
