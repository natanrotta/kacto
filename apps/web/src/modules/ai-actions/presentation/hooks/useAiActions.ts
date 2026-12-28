import { useCallback, useEffect, useRef } from "react";
import { isAiActionRunning } from "@pingo/shared-types";
import {
  keepPreviousData,
  type QueryClient,
  QueryObserver,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useLiveEvents } from "@/shared/hooks/useLiveEvents";
import { useNotificationSound } from "@/shared/hooks/useNotificationSound";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";
import type {
  AiActionDetail,
  AiActionListFilter,
  AiActionListTab,
} from "@/modules/ai-actions/domain/entities/AiAction";

/** One subscription for the signed-in shell, even when the actions page is closed. */
export function useAiActionsLive(enabled: boolean) {
  const client = useQueryClient();
  const play = useNotificationSound();
  const keys = queryKeys.aiActions;
  const batch = useRef<{
    ids: Set<string>;
    summary: boolean;
    announce: boolean;
    cancel: () => void;
  } | null>(null);
  const clear = useCallback(() => {
    if (batch.current) batch.current.cancel();
    batch.current = null;
  }, []);
  useEffect(() => clear, [clear, client, enabled]);
  const reconcile = () => {
    clear();
    // An initial query without data would otherwise share its original
    // (pre-ready) promise and miss the event in the subscription gap.
    void client.cancelQueries({
      queryKey: keys.all,
      predicate: (q) =>
        q.state.data === undefined &&
        q.state.fetchStatus === "fetching" &&
        q.getObserversCount() > 0 &&
        ["summary", "actions", "agents", "action"].includes(
          String(q.queryKey[1]),
        ),
    });
    void invalidateLists(client);
    void client.invalidateQueries({ queryKey: [...keys.all, "action"] });
  };
  useLiveEvents(
    {
      onReady: reconcile,
      onEvent(event) {
        if (event.type !== "ai_action.updated" || !event.actionId) return;
        if (!batch.current) {
          const flush = () => {
            const pending = batch.current;
            batch.current = null;
            if (!pending) return;
            if (pending.announce) play();
            if (pending.summary)
              void client.invalidateQueries({ queryKey: keys.summary() });
            void client.invalidateQueries({ queryKey: keys.actionLists() });
            void client.invalidateQueries({ queryKey: keys.agents() });
            for (const id of pending.ids)
              void client.invalidateQueries({ queryKey: keys.action(id) });
          };
          // A background tab can suspend animation frames indefinitely.
          const hidden = document.visibilityState === "hidden";
          const handle = hidden
            ? window.setTimeout(flush, 0)
            : requestAnimationFrame(flush);
          const cancel = () =>
            hidden ? window.clearTimeout(handle) : cancelAnimationFrame(handle);
          batch.current = {
            cancel,
            ids: new Set(),
            summary: false,
            announce: false,
          };
        }
        batch.current.ids.add(event.actionId);
        batch.current.summary ||= event.pendingChange !== "none";
        batch.current.announce ||= event.pendingChange === "entered";
      },
      onResync(reason) {
        if (reason !== "fallback") reconcile();
      },
    },
    enabled,
  );
}
/** How many approvals and handoffs wait for the user: the badge of the menu
 *  and of the Pendentes tab. */
export function useAiSummary(enabled = true) {
  return useQuery({
    enabled,
    queryKey: queryKeys.aiActions.summary(),
    queryFn: ({ signal }) => repositories.aiActions.summary(signal),
  });
}

/** Pendentes or Histórico under a filter, the newest first, a page at a
 *  time. Live events refresh both lists. */
export function useAiActionsList(
  tab: AiActionListTab,
  filter: AiActionListFilter,
) {
  return useInfiniteQuery({
    queryKey: queryKeys.aiActions.actions(tab, filter),
    queryFn: ({ pageParam, signal }) =>
      repositories.aiActions.list(
        { tab, ...filter, ...(pageParam ? { cursor: pageParam } : {}) },
        signal,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    placeholderData: keepPreviousData,
  });
}

/**
 * The handoff that waits on a chat or on a deal, if any: what its banner
 * says. Read again with the lists, so an answer anywhere takes it away.
 */
export function useOpenHandoff(
  target: { chatId: string } | { dealId: string },
  enabled = true,
) {
  const filter: AiActionListFilter = { ...target, kinds: ["handoff"] };
  const { data } = useQuery({
    queryKey: queryKeys.aiActions.actions("pending", filter),
    queryFn: ({ signal }) =>
      repositories.aiActions.list(
        { tab: "pending", ...filter, limit: 1 },
        signal,
      ),
    enabled,
  });
  return data?.items[0] ?? null;
}

/** An action with its body and what happened to it. */
export function useAiAction(id: string | null) {
  return useQuery({
    queryKey: queryKeys.aiActions.action(id ?? ""),
    queryFn: ({ signal }) =>
      repositories.aiActions.getById(id as string, signal),
    enabled: Boolean(id),
  });
}

export type AiActionDecision =
  "approve" | "refuse" | "adjust" | "assume" | "close" | "confirm" | "retry";

/** What a person said of an action. Only an adjustment has a reason. */
type AiActionAnswer =
  | { id: string; decision: Exclude<AiActionDecision, "adjust"> }
  | { id: string; decision: "adjust"; reason: string };

function invalidateLists(queryClient: QueryClient) {
  return Promise.all(
    [
      queryKeys.aiActions.actionLists(),
      queryKeys.aiActions.summary(),
      queryKeys.aiActions.agents(),
    ].map((queryKey) => queryClient.invalidateQueries({ queryKey })),
  );
}

/**
 * An answer to an action. The one open in the modal takes the result at once;
 * the two lists, the badge and the agents' counts are read again, also on an
 * error: someone may have answered first (`AI_ACTION_NOT_PENDING`).
 */
export function useAnswerAiAction() {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (answer: AiActionAnswer) =>
      answer.decision === "adjust"
        ? repositories.aiActions.adjust(answer.id, answer.reason)
        : repositories.aiActions[answer.decision](answer.id),
    onSuccess: (detail: AiActionDetail) => {
      queryClient.setQueryData(queryKeys.aiActions.action(detail.id), detail);
    },
    onError: (error, { id }) => {
      handleError(error);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.aiActions.action(id),
      });
    },
    onSettled: () => invalidateLists(queryClient),
  });
}

/**
 * Keep the action observed after the modal closes. Read once in case the run
 * already ended, then let SSE invalidate it. The timeout only releases the
 * observer if the run never finishes.
 */
export function useFollowAiActionRun() {
  const client = useQueryClient();
  return useCallback(
    (id: string) =>
      new Promise<AiActionDetail | null>((resolve) => {
        const observer = new QueryObserver(client, {
          queryKey: queryKeys.aiActions.action(id),
          queryFn: ({ signal }) => repositories.aiActions.getById(id, signal),
          staleTime: 0,
          refetchOnMount: "always",
        });
        const finish = (detail: AiActionDetail | null) => {
          clearTimeout(timeout);
          observer.destroy();
          resolve(detail);
        };
        const timeout = setTimeout(() => finish(null), 10 * 60_000);
        observer.subscribe(({ data, isFetching, isError }) => {
          if (isFetching) return;
          if (isError) finish(null);
          else if (data && !isAiActionRunning(data.status)) finish(data);
        });
      }),
    [client],
  );
}
