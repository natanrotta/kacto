import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import type { OperationInput, OperationView } from "@pingo/shared-types";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { STALE_TIMES } from "@/core/query/staleTimes";
import { useErrorHandler } from "@/core/query/useErrorHandler";
const key = [...queryKeys.aiActions.all, "operation"] as const;
export function useOperation(cursor?: string) {
  return useQuery({
    queryKey: [...key, cursor],
    queryFn: ({ signal }) =>
      repositories.agents.operation(
        { action: "get", cursor },
        signal,
      ) as Promise<OperationView>,
    refetchInterval: cursor ? false : STALE_TIMES.subscription,
  });
}
export function useOperationChange() {
  const client = useQueryClient(),
    { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (input: OperationInput) => repositories.agents.operation(input),
    onSuccess: (_, input) =>
      input.action === "simulate"
        ? undefined
        : client.invalidateQueries({ queryKey: key }),
    onError: (e) => handleError(e),
  });
}
