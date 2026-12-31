import { useState } from "react";

import { useTranslation } from "react-i18next";
import type { ContactDealDTO } from "@kacto/shared-types";

import { useNotify } from "@/shared/hooks/useNotify";
import { useAgentsListQuery } from "@/modules/ai-actions";
import type { Contact, TagWithCount } from "@/modules/contacts";
import {
  useDealQuery,
  useTimeline,
  useRefreshContactDeals,
} from "@/modules/pipeline/application/queries/usePipelineDeals";
import {
  usePipelineDetailQuery,
  usePipelineGroupsQuery,
} from "@/modules/pipeline/application/queries/usePipeline";
import {
  useMoveDealMutation,
  useTimelineMutation,
  useUpdateDealStatusMutation,
} from "@/modules/pipeline/application/mutations/usePipelineDealsMutations";
import type { DealTab } from "@/modules/pipeline/hooks/useDealEditorController";

export interface ChatDealEditorProps {
  selected: ContactDealDTO;
  chatId?: string;
  contact: Contact;
  tags: TagWithCount[];
  areTagsLoaded: boolean;
  now: number;
}
export function useChatDealEditorController({
  selected,
  chatId,
  contact,
}: ChatDealEditorProps) {
  const { t } = useTranslation("pipeline");
  const refresh = useRefreshContactDeals(contact.id);
  const { showSuccess } = useNotify();
  const { id, pipelineId } = selected;
  const timeline = useTimeline(pipelineId, id, chatId);
  const link = useTimelineMutation(pipelineId, id, chatId);
  const query = useDealQuery(pipelineId, id);
  const detail = usePipelineDetailQuery(pipelineId);
  const agents = useAgentsListQuery();
  const [tab, setTab] = useState<DealTab>("deal");
  const [state, setState] = useState({ hasChanges: false, isSaving: false });
  const [panel, setPanel] = useState<"origin" | "stages" | null>(null);
  const groups = usePipelineGroupsQuery(panel === "origin");
  const [closing, setClosing] = useState<"WON" | "LOST" | null>(null);
  const status = useUpdateDealStatusMutation(pipelineId);
  const move = useMoveDealMutation(pipelineId, {}, "manual");
  const [version, setVersion] = useState(0);
  const closePanel = () => {
    setPanel(null);
    refresh();
    void query.refetch();
  };
  const done = () => {
    setClosing(null);
    setVersion((v) => v + 1);
    refresh();
    showSuccess(t("deals.modal.saved"));
  };
  const changeStatus = (
    next: "WON" | "LOST" | "OPEN",
    lostReasonId?: string,
  ) => {
    status.mutate(
      { id, input: { status: next, ...(lostReasonId && { lostReasonId }) } },
      { onSuccess: done },
    );
  };
  const moveStage = (stageId: string) => {
    const deal = query.data;
    if (!deal) return;
    move.mutate(
      { deal, toStageId: stageId, place: { index: 0 } },
      { onSuccess: done },
    );
  };
  return {
    timeline,
    link,
    t,
    query,
    detail,
    agents,
    tab,
    setTab,
    state,
    setState,
    panel,
    setPanel,
    groups,
    closing,
    setClosing,
    status,
    move,
    version,
    closePanel,
    changeStatus,
    moveStage,
    refresh,
  };
}
