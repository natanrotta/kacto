import { useQuery } from "@tanstack/react-query";

import { repositories } from "@/core/di/repositories";

import { queryKeys } from "@/core/query/queryKeys";

/** Every model the user can apply. */
export function useMarketplaceModelsQuery() {
  return useQuery({
    queryKey: queryKeys.marketplace.list(),
    queryFn: async ({ signal }) =>
      (await repositories.marketplace.list(signal)).models,
  });
}

/** One model and what applying it would do. Never from the cache: the account
 *  may have changed since the last time it was opened. */
export function useMarketplaceModelQuery(key: string) {
  return useQuery({
    queryKey: queryKeys.marketplace.detail(key),
    queryFn: ({ signal }) => repositories.marketplace.get(key, signal),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
}
