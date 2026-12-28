import { useQuery } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { STALE_TIMES } from "@/core/query/staleTimes";

/** The account's agents: the ones made here and the ones a connection made. */
export function useAgentsListQuery({
  watchQueue = false,
  enabled = true,
} = {}) {
  return useQuery({
    queryKey: queryKeys.aiActions.agents(),
    enabled,
    refetchInterval: watchQueue ? STALE_TIMES.subscription : false,
    queryFn: ({ signal }) => repositories.agents.list(signal),
  });
}
