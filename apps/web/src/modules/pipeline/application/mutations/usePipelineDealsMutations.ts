import { timelineKey } from "../queries/usePipelineDeals";
import { useBulkMutation } from "@/shared/hooks/useBulkMutation";
import {
  type InfiniteData,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { type BulkDealActionDTO } from "@kacto/shared-types";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";
import {
  moveScope,
  queueBoardRead,
} from "@/modules/pipeline/application/realtime/usePipelineLive";
import { refreshRefusedTemplates } from "@/modules/custom-fields";
import type {
  CreateDealInput,
  DealAssigneeTarget,
  DealCard,
  DealFilter,
  DealPage,
  DealSort,
  ImportDealsInput,
  PipelineBoard,
  UpdateDealInput,
  UpdateDealStatusInput,
} from "@/modules/pipeline/domain/entities/Pipeline";
import {
  type DropPlace,
  withCardMoved,
} from "@/modules/pipeline/application/cache/dealMove";

/** A new lost reason, picked at once; every list of them is read again. */
export function useCreateLostReasonMutation() {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (label: string) =>
      repositories.pipeline.createLostReason(label),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.pipeline.lostReasons(),
      }),
    onError: (error) => handleError(error),
  });
}

/** After a deal changes: the origin's columns and counts, the counts of the
 *  selector and the stage editor, and the deal itself when known. */
function useRefreshDeals() {
  const queryClient = useQueryClient();
  return (pipelineId: string, deal?: DealCard) => {
    if (deal)
      queryClient.setQueryData(
        queryKeys.pipeline.deal(pipelineId, deal.id),
        deal,
      );
    return Promise.all([
      queryClient.invalidateQueries({
        queryKey: queryKeys.pipeline.deals(pipelineId),
      }),
      queryClient.invalidateQueries({ queryKey: queryKeys.pipeline.groups() }),
      queryClient.invalidateQueries({
        queryKey: queryKeys.pipeline.detail(pipelineId),
      }),
    ]);
  };
}

/** The modal shows a refusal. */
export function useCreateDealMutation(pipelineId: string) {
  const refresh = useRefreshDeals();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateDealInput) =>
      repositories.pipeline.createDeal(pipelineId, input),
    onError: (error) => refreshRefusedTemplates(queryClient, error),
    onSuccess: (deal) => refresh(pipelineId, deal),
  });
}

/** No `onError`: the modal shows it. */
export function useImportDealsMutation(pipelineId: string) {
  const client = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: (input: ImportDealsInput) =>
      repositories.pipeline.importDeals(pipelineId, input),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: queryKeys.bulkOperations });
    },
  });
}

export function useUpdateDealStatusMutation(pipelineId: string) {
  const refresh = useRefreshDeals();
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateDealStatusInput }) =>
      repositories.pipeline.updateDealStatus(id, input),
    onSuccess: (deal) =>
      Promise.all([
        refresh(pipelineId, deal),
        queryClient.invalidateQueries({
          queryKey: queryKeys.pipeline.lostReasons(),
        }),
      ]),
    onError: (error) => handleError(error),
  });
}

export interface DealMove {
  deal: DealCard;
  toStageId: string;
  place: DropPlace;
}

type ColumnData = InfiniteData<DealPage, string | null>;

/**
 * A card dropped on the board: it moves on screen at once (the columns, the
 * counts of the filter shown and the open deal), the server places it, and a
 * failure puts back what the move changed. One move at a time, in the order
 * they were made; affected columns are read after the last answer.
 */
export function useMoveDealMutation(
  pipelineId: string,
  filter: DealFilter,
  sort: DealSort,
) {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    scope: { id: moveScope(pipelineId) },
    mutationFn: ({ deal, toStageId, place }: DealMove) =>
      repositories.pipeline.moveDeal(deal.id, {
        stageId: toStageId,
        ...(place.beforeId ? { beforeId: place.beforeId } : {}),
        ...(place.afterId ? { afterId: place.afterId } : {}),
      }),
    onMutate: async ({ deal, toStageId, place }) => {
      const from = queryKeys.pipeline.column(
        pipelineId,
        deal.stageId,
        filter,
        sort,
      );
      const to = queryKeys.pipeline.column(pipelineId, toStageId, filter, sort);
      const board = queryKeys.pipeline.board(pipelineId, filter);
      const open = queryKeys.pipeline.deal(pipelineId, deal.id);
      const touched = [from, to, board, open];
      await Promise.all(
        touched.map((queryKey) => queryClient.cancelQueries({ queryKey })),
      );
      const snapshot = touched.map(
        (key) => [key, queryClient.getQueryData(key)] as const,
      );

      const changesStage = deal.stageId !== toStageId;
      // Only a closed deal sits in Concluído, and leaving it opens the deal.
      const reopens = changesStage && deal.status !== "OPEN";
      const moved: DealCard = reopens
        ? {
            ...deal,
            stageId: toStageId,
            status: "OPEN",
            lostReason: null,
            closedAt: null,
          }
        : { ...deal, stageId: toStageId };
      if (changesStage) {
        queryClient.setQueryData<ColumnData>(from, (data) =>
          data ? withCardMoved(data, deal, null) : data,
        );
        queryClient.setQueryData<PipelineBoard>(
          board,
          (counts) =>
            counts && {
              ...counts,
              stages: counts.stages.map((item) => ({
                ...item,
                count:
                  item.count +
                  (item.stageId === toStageId
                    ? 1
                    : item.stageId === deal.stageId
                      ? -1
                      : 0),
              })),
              ...(reopens
                ? {
                    open: counts.open + 1,
                    won: counts.won - (deal.status === "WON" ? 1 : 0),
                    lost: counts.lost - (deal.status === "LOST" ? 1 : 0),
                  }
                : {}),
            },
        );
      }
      queryClient.setQueryData<ColumnData>(to, (data) =>
        data ? withCardMoved(data, moved, place.index) : data,
      );
      queryClient.setQueryData<DealCard>(open, (current) =>
        current ? { ...current, ...moved } : current,
      );
      return { snapshot };
    },
    onError: (error, _move, context) => {
      for (const [key, data] of context?.snapshot ?? [])
        queryClient.setQueryData(key, data);
      handleError(error);
    },
    onSettled: (saved, error, { deal, toStageId }) => {
      // A concurrent move may have a third end. After rollback refresh
      // the whole board because the server position is no longer known.
      const stages = [deal.stageId, toStageId];
      if (saved) stages.push(saved.stageId);
      queueBoardRead(queryClient, pipelineId, error ? "all" : stages);
    },
  });
}

/** One write at a time, each with the whole list: two quick changes never
 *  answer out of order, and the last one wins. */
export function useSetDealTagsMutation(pipelineId: string) {
  const refresh = useRefreshDeals();
  const { handleError } = useErrorHandler();
  return useMutation({
    scope: { id: "pipeline-deal-tags" },
    mutationFn: ({ id, tagIds }: { id: string; tagIds: string[] }) =>
      repositories.pipeline.setDealTags(id, tagIds),
    onSuccess: (deal) => refresh(pipelineId, deal),
    onError: (error) => handleError(error),
  });
}

/** The deal's value, saved from the deal modal. */
export function useUpdateDealMutation(pipelineId: string) {
  const refresh = useRefreshDeals();
  const { handleError } = useErrorHandler();
  return useMutation({
    scope: { id: "pipeline-deal-fields" },
    mutationFn: ({ id, input }: { id: string; input: UpdateDealInput }) =>
      repositories.pipeline.updateDeal(id, input),
    onSuccess: (deal) => refresh(pipelineId, deal),
    onError: (error) => handleError(error),
  });
}

/**
 * Hands a deal over, from its modal. The open deal says who it is with as
 * soon as the API answers; the columns, the counts (the board may be filtered
 * by assignee) and the deal's history are read again, also on a failure: it
 * may have changed hands elsewhere. The agents' counts are read again too.
 */
export function useSetDealAssigneeMutation(pipelineId: string) {
  const refresh = useRefreshDeals();
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    scope: { id: "pipeline-deal-assignee" },
    mutationFn: ({
      id,
      assignee,
    }: {
      id: string;
      assignee: DealAssigneeTarget;
    }) => repositories.pipeline.setDealAssignee(id, assignee),
    onSuccess: (assignee, { id }) => {
      queryClient.setQueryData<DealCard>(
        queryKeys.pipeline.deal(pipelineId, id),
        (deal) => deal && { ...deal, assignee },
      );
      void queryClient.invalidateQueries({
        queryKey: queryKeys.aiActions.agents(),
      });
      // A handoff that waited here is closed when a person takes it.
      void queryClient.invalidateQueries({
        queryKey: queryKeys.aiActions.actionLists(),
      });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.aiActions.summary(),
      });
    },
    onError: (error) => handleError(error),
    onSettled: () => refresh(pipelineId),
  });
}

/** Writes a note in the deal: its history, open then, shows it. */
export function useAddDealNoteMutation(pipelineId: string, id: string) {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (text: string) => repositories.pipeline.addDealNote(id, text),
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.pipeline.dealHistory(pipelineId, id),
      }),
    onError: (error) => handleError(error),
  });
}

/** Read again on a failure too: the deal may be gone already. */
export function useDeleteDealMutation(pipelineId: string) {
  const refresh = useRefreshDeals();
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (id: string) => repositories.pipeline.deleteDeal(id),
    onSuccess: (_, id) =>
      queryClient.removeQueries({
        queryKey: queryKeys.pipeline.deal(pipelineId, id),
      }),
    onSettled: () => refresh(pipelineId),
    onError: (error) => handleError(error),
  });
}

export function useBulkDealsMutation(pipelineId: string) {
  return useBulkMutation((input: BulkDealActionDTO, ids) =>
    repositories.pipeline.bulkDeals(pipelineId, input, ids),
  );
}

export function useTimelineMutation(
  pipeline: string,
  id: string,
  chatId?: string,
) {
  const cache = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (linked: boolean) =>
      repositories.pipeline.setDealTimeline(id, chatId!, { linked }),
    onSuccess: (data) => {
      cache.setQueryData(timelineKey(pipeline, id, chatId), data);
    },
    onError: (error) => handleError(error),
  });
}
