import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type {
  OperationChoices,
  OperationChoicePage,
  OperationView,
} from "@pingo/shared-types";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { STALE_TIMES } from "@/core/query/staleTimes";

export const key = [...queryKeys.aiActions.all, "operation"] as const;
export function useOperationQuery() {
  return useQuery({
    queryKey: key,
    queryFn: ({ signal }) =>
      repositories.agents.operation(
        { action: "get", includeTraces: false },
        signal,
      ) as Promise<OperationView>,
    staleTime: STALE_TIMES.subscription,
  });
}

export function useOperationChoices(query: OperationChoices, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: [...key, "choices", query],
    enabled,
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) =>
      repositories.agents.operation(
        {
          action: "choices",
          query: { ...query, ...(pageParam && { cursor: pageParam }) },
        },
        signal,
      ) as Promise<OperationChoicePage>,
    getNextPageParam: (page) => page.meta.nextCursor,
    staleTime: STALE_TIMES.subscription,
  });
}
