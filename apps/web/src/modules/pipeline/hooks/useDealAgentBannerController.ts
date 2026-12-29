import { useTranslation } from "react-i18next";
import { useOpenHandoffQuery } from "@/modules/ai-actions";
import type { DealCard } from "@/modules/pipeline/domain/entities/Pipeline";
import { useDealAssignee } from "@/modules/pipeline/hooks/useDealAssignee";

export interface DealAgentBannerProps {
  deal: Pick<DealCard, "id" | "assignee">;
  pipelineId: string;
}
export function useDealAgentBannerController({
  deal,
  pipelineId,
}: DealAgentBannerProps) {
  const { t } = useTranslation("pipeline");
  const { assign, isSaving } = useDealAssignee(pipelineId, deal.id);
  const handoff = useOpenHandoffQuery({ dealId: deal.id });
  const { assignee } = deal;
  const agent =
    handoff?.agent ?? (assignee?.type === "agent" ? assignee : null);
  return { t, assign, isSaving, handoff, agent };
}
