import { useTranslation } from "react-i18next";

import { useWorkExecutionsInfiniteQuery } from "@/modules/ai-actions/application/queries/useAgentWorks";

import type { TraceProps } from "@/modules/ai-actions/hooks/useEventsController";

export function useExecutionsController({ agentId, work }: TraceProps) {
  const { t } = useTranslation("aiActions");
  const query = useWorkExecutionsInfiniteQuery(agentId, work.id);
  const items = query.data?.pages.flatMap((page) => page.items);
  return { work, t, query, items };
}
