import { useCallback } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

/** Every group, the default first, with its origins and their counts. */
export function usePipelineGroupsQuery(enabled = true) {
  return useQuery({
    enabled,
    queryKey: queryKeys.pipeline.groups(),
    queryFn: ({ signal }) => repositories.pipeline.listGroups(signal),
  });
}

/** One origin with its group and stages; none read with no id. */
export function usePipelineDetailQuery(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.pipeline.detail(id ?? ""),
    queryFn: ({ signal }) =>
      repositories.pipeline.getPipeline(id ?? "", signal),
    enabled: Boolean(id),
    retry: false,
  });
}

export function usePipelineRetirement(id: string | undefined) {
  return useQuery({
    queryKey: [...queryKeys.pipeline.detail(id ?? ""), "retirement"],
    queryFn: ({ signal }) => repositories.pipeline.retirement(id!, signal),
    enabled: !!id,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
}
export function useInvalidatePipelineGroups() {
  const queryClient = useQueryClient();
  return useCallback(
    () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.pipeline.groups() }),
    [queryClient],
  );
}
