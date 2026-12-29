import { nextPage } from "@/core/query/pagination";
import { useInfiniteQuery } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { STALE_TIMES } from "@/core/query/staleTimes";

/** The queue of an agent, the newest first. It moves on its own, so it is
 *  read again while it is open. */
export function useAgentWorksInfiniteQuery(agentId: string) {
  return useInfiniteQuery({
    queryKey: queryKeys.aiActions.works(agentId),
    queryFn: ({ pageParam, signal }) =>
      repositories.agents.listWorks(agentId, pageParam ?? undefined, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (page, _pages, _previous, seen) =>
      nextPage({ items: page.items, nextCursor: page.nextCursor }, seen),
    staleTime: STALE_TIMES.volatile,
    refetchOnMount: "always",
    refetchInterval: STALE_TIMES.subscription,
  });
}

export function useWorkEventsInfiniteQuery(agentId: string, workId: string) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.aiActions.works(agentId), workId, "events"],
    queryFn: ({ pageParam, signal }) =>
      repositories.agents.workEvents(agentId, workId, pageParam, signal),
    initialPageParam: 0,
    getNextPageParam: (page, _pages, _previous, seen) =>
      nextPage({ items: page.events, nextCursor: page.nextAfter }, seen),
    refetchOnMount: "always",
    refetchInterval: STALE_TIMES.subscription,
  });
}
export function useWorkExecutionsInfiniteQuery(
  agentId: string,
  workId: string,
) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.aiActions.works(agentId), workId, "executions"],
    queryFn: ({ pageParam, signal }) =>
      repositories.agents.workExecutions(
        agentId,
        workId,
        pageParam ?? undefined,
        signal,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (page, _pages, _previous, seen) =>
      nextPage({ items: page.items, nextCursor: page.nextCursor }, seen),
    refetchOnMount: "always",
    refetchInterval: STALE_TIMES.subscription,
  });
}
export function useWorkAttemptsInfiniteQuery(agentId: string, workId: string) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.aiActions.works(agentId), workId, "attempts"],
    queryFn: ({ pageParam, signal }) =>
      repositories.agents.workAttempts(
        agentId,
        workId,
        pageParam ?? undefined,
        signal,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (page, _pages, _previous, seen) =>
      nextPage({ items: page.items, nextCursor: page.nextCursor }, seen),
    refetchOnMount: "always",
    refetchInterval: STALE_TIMES.subscription,
  });
}
