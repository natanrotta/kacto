import { useQuery } from "@tanstack/react-query";
import type { OperationView } from "@pingo/shared-types";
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
