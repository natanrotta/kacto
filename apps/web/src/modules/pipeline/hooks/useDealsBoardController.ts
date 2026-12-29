import { readBoardFilter } from "@/modules/pipeline/utils/boardFilters";
import { useSelectedFilterIdsQuery } from "@/modules/contacts";
import { useBoardSelection } from "@/modules/pipeline/hooks/useBoardSelection";
import { usePipelineLive } from "@/modules/pipeline/application/realtime/usePipelineLive";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { useTranslation } from "react-i18next";
import { useAgentsListQuery } from "@/modules/ai-actions";
import { useUserAvatarRef } from "@/modules/auth";
import { useTagsQuery } from "@/modules/contacts";
import type {
  DealCard,
  PipelineDetail,
  PipelineStage,
} from "@/modules/pipeline/domain/entities/Pipeline";
import { useBoardFilters } from "@/modules/pipeline/hooks/useBoardFilters";
import { usePipelineBoardQuery } from "@/modules/pipeline/application/queries/usePipelineDeals";
import {
  useDeleteDealMutation,
  useMoveDealMutation,
  useUpdateDealStatusMutation,
} from "@/modules/pipeline/application/mutations/usePipelineDealsMutations";
import type { DropPlace } from "@/modules/pipeline/application/cache/dealMove";
import { isBoardFiltered } from "@/modules/pipeline/utils/boardFilters";

import { useNotify } from "@/shared/hooks/useNotify";

export interface DealsBoardProps {
  /** The origin shown. Mount one board per origin (`key`). */
  detail: PipelineDetail;
  /** A new deal, in a stage: the "+" of a column. The page owns the form. */
  onCreate: (stageId: string) => void;
  /** The gear of the toolbar: the page owns the stages editor and the
   *  webhooks. */
  onEditStages: () => void;
  onOpenWebhooks: () => void;
}

/** `dropped`: the card was dropped on Concluído, won or lost is chosen. */
/** The search param of a deal to open (`ContactDealsTab` writes it). */
const DEAL_PARAM = "deal";

type Closing = { deal: DealCard; status: "WON" | "LOST"; dropped?: boolean };
export function useDealsBoardController({
  detail,
  onCreate,
  onEditStages,
  onOpenWebhooks,
}: DealsBoardProps) {
  const { t } = useTranslation("pipeline");
  const { showSuccess } = useNotify();
  const pipelineId = detail.pipeline.id;
  // `?deal=<id>` (a contact's deal, from its modal) opens that deal; the
  // param leaves the URL once read, so closing the modal is not undone.
  const [params, setParams] = useSearchParams();
  const linkedDealId = params.get(DEAL_PARAM);
  const [openDealId, setOpenDealId] = useState<string | null>(linkedDealId);
  const [agentsOpen, setAgentsOpen] = useState(false);
  const read = readBoardFilter(params);
  const knownTagIds = useSelectedFilterIdsQuery("tags", read.tagIds, true);
  const agentsQuery = useAgentsListQuery({
    enabled:
      agentsOpen ||
      !!openDealId ||
      !["all", "user", "none"].includes(read.assignee),
  });
  const userAvatarRef = useUserAvatarRef();
  const agents = useMemo(
    () => (agentsQuery.data ?? []).filter((agent) => agent.active),
    [agentsQuery.data],
  );
  const knownAgentIds = useMemo(
    () => (agentsQuery.data ? new Set(agents.map((agent) => agent.id)) : null),
    [agentsQuery.data, agents],
  );
  const filters = useBoardFilters(knownTagIds, knownAgentIds);
  const boardQuery = usePipelineBoardQuery(pipelineId, filters.filter);
  usePipelineLive(pipelineId);
  const updateStatus = useUpdateDealStatusMutation(pipelineId);
  const deleteDeal = useDeleteDealMutation(pipelineId);
  const moveDeal = useMoveDealMutation(
    pipelineId,
    filters.filter,
    filters.sort,
  );
  // Days in a stage are counted from when the board opened.
  const [now] = useState(() => Date.now());
  useEffect(() => {
    if (!linkedDealId) return;
    setOpenDealId(linkedDealId);
    setParams(
      (current) => {
        const next = new URLSearchParams(current);
        next.delete(DEAL_PARAM);
        return next;
      },
      { replace: true },
    );
  }, [linkedDealId, setParams]);
  const [closing, setClosing] = useState<Closing | null>(null);
  const [removing, setRemoving] = useState<DealCard | null>(null);

  const scope = JSON.stringify([
    pipelineId,
    detail.stages.map((stage) => stage.id),
    filters.filter,
    filters.sort,
  ]);
  const { selected, toggleSelection, finishSelection, clearSelection } =
    useBoardSelection(scope);
  const tagsQuery = useTagsQuery(!!openDealId || selected.size > 0);
  const tags = tagsQuery.data ?? [];
  const isFiltered = isBoardFiltered(filters.filter);

  const addToStage = useCallback(
    (stage: PipelineStage) => onCreate(stage.id),
    [onCreate],
  );
  const openDeal = useCallback((deal: DealCard) => setOpenDealId(deal.id), []);
  const closeDeal = useCallback(
    (deal: DealCard, status: "WON" | "LOST") => setClosing({ deal, status }),
    [],
  );
  const reopen = useCallback(
    (deal: DealCard) =>
      updateStatus.mutate(
        { id: deal.id, input: { status: "OPEN" } },
        { onSuccess: () => showSuccess(t("deals.close.reopened")) },
      ),
    [updateStatus, showSuccess, t],
  );
  const remove = useCallback((deal: DealCard) => setRemoving(deal), []);
  const { mutate: move } = moveDeal;
  const moveTo = useCallback(
    (deal: DealCard, toStageId: string, place: DropPlace) =>
      move({ deal, toStageId, place }),
    [move],
  );
  const dropOnExit = useCallback(
    (deal: DealCard) => setClosing({ deal, status: "WON", dropped: true }),
    [],
  );
  const moveToStage = useCallback(
    (deal: DealCard, stageId: string) =>
      move(
        { deal, toStageId: stageId, place: { index: 0 } },
        {
          onSuccess: () =>
            showSuccess(
              t("deals.drag.moved", {
                stage:
                  detail.stages.find((stage) => stage.id === stageId)?.name ??
                  "",
              }),
            ),
        },
      ),
    [move, showSuccess, t, detail.stages],
  );

  const confirmClose = (lostReasonId: string | undefined) => {
    if (!closing) return;
    const { deal, status } = closing;
    updateStatus.mutate(
      {
        id: deal.id,
        input:
          status === "LOST" && lostReasonId
            ? { status, lostReasonId }
            : { status },
      },
      {
        onSuccess: () => {
          showSuccess(
            t(status === "WON" ? "deals.close.won" : "deals.close.lost"),
          );
          setClosing(null);
          // Closed from its modal: the modal goes with it.
          setOpenDealId((open) => (open === deal.id ? null : open));
        },
      },
    );
  };

  const confirmRemove = () => {
    if (!removing) return;
    const id = removing.id;
    deleteDeal.mutate(id, {
      onSuccess: () => {
        finishSelection([id]);
        showSuccess(t("deals.remove.done"));
        if (openDealId === id) setOpenDealId(null);
      },
      onSettled: () => setRemoving(null),
    });
  };
  return {
    detail,
    onEditStages,
    onOpenWebhooks,
    t,
    pipelineId,
    tagsQuery,
    userAvatarRef,
    agents,
    setAgentsOpen,
    filters,
    boardQuery,
    updateStatus,
    deleteDeal,
    now,
    openDealId,
    setOpenDealId,
    closing,
    setClosing,
    removing,
    setRemoving,
    scope,
    selected,
    toggleSelection,
    finishSelection,
    clearSelection,
    tags,
    isFiltered,
    addToStage,
    openDeal,
    closeDeal,
    reopen,
    remove,
    moveTo,
    dropOnExit,
    moveToStage,
    confirmClose,
    confirmRemove,
  };
}
