import { useTranslation } from "react-i18next";

import { useWorkAttemptsInfiniteQuery } from "@/modules/ai-actions/application/queries/useAgentWorks";

import type { TraceProps } from "@/modules/ai-actions/hooks/useEventsController";

export function useAttemptsController({ agentId, work }: TraceProps) {
  const { t } = useTranslation("aiActions");
  const query = useWorkAttemptsInfiniteQuery(agentId, work.id);
  const items = query.data?.pages.flatMap((page) => page.items);
  return { t, query, items };
}
