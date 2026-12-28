import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";
import type { ApplyModelInput } from "@/modules/marketplace/domain/entities/MarketplaceModel";

/** Every model the user can apply. */
export function useMarketplaceModels() {
  return useQuery({
    queryKey: queryKeys.marketplace.list(),
    queryFn: async ({ signal }) =>
      (await repositories.marketplace.list(signal)).models,
  });
}

/** One model and what applying it would do. Never from the cache: the account
 *  may have changed since the last time it was opened. */
export function useMarketplaceModel(key: string) {
  return useQuery({
    queryKey: queryKeys.marketplace.detail(key),
    queryFn: ({ signal }) => repositories.marketplace.get(key, signal),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
}

export function useApplyMarketplaceModel(key: string) {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (input: ApplyModelInput) =>
      repositories.marketplace.apply(key, input),
    // Also after a failure: the answer may be lost after it was applied.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.tags.all });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.marketplace.list(),
      });
    },
    onError: (error) => handleError(error),
  });
}
