import { useState } from "react";

import { useTranslation } from "react-i18next";
import type { AgentRefDTO } from "@pingo/shared-types";

import { useContactQuery, type TagWithCount } from "@/modules/contacts";
import type {
  DealCard,
  PipelineStage,
} from "@/modules/pipeline/domain/entities/Pipeline";
import { type DealTab } from "@/modules/pipeline/components/DealEditor";
import { useDealQuery } from "@/modules/pipeline/application/queries/usePipelineDeals";

export interface DealModalProps {
  /** The deal shown; null keeps the modal closed. */
  dealId: string | null;
  pipelineId: string;
  stages: PipelineStage[];
  tags: TagWithCount[];
  /** The tags were read: a tag the contact has and they do not was deleted. */
  areTagsLoaded: boolean;
  /** The agents a deal can go to (the active ones). */
  agents: readonly AgentRefDTO[];
  now: number;
  onClose: () => void;
  /** Won or lost: confirmed (and a reason asked) first. */
  onCloseDeal: (deal: DealCard, status: "WON" | "LOST") => void;
  onReopen: (deal: DealCard) => void;
  onRemove: (deal: DealCard) => void;
  /** An open deal to the top of another open stage. */
  onMoveStage: (deal: DealCard, stageId: string) => void;
}
export function useDealModalController({
  dealId,
  pipelineId,
  stages,
  tags,
  areTagsLoaded,
  agents,
  now,
  onClose,
  onCloseDeal,
  onReopen,
  onRemove,
  onMoveStage,
}: DealModalProps) {
  const { t } = useTranslation("pipeline");
  const query = useDealQuery(pipelineId, dealId);
  const deal = query.data;
  const contactQuery = useContactQuery(deal?.contact.id ?? null);
  const contact = contactQuery.data;
  const [tab, setTab] = useState<DealTab>("deal");
  const [state, setState] = useState({ hasChanges: false, isSaving: false });

  const close = () => {
    setTab("deal");
    onClose();
  };
  return {
    dealId,
    pipelineId,
    stages,
    tags,
    areTagsLoaded,
    agents,
    now,
    onClose,
    onCloseDeal,
    onReopen,
    onRemove,
    onMoveStage,
    t,
    query,
    deal,
    contactQuery,
    contact,
    tab,
    setTab,
    state,
    setState,
    close,
  };
}
