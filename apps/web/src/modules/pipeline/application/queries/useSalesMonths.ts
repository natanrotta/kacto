import { useQuery } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
export const salesKey = [...queryKeys.pipeline.all, "sales-months"] as const;
export function useSalesMonths() {
  return useQuery({
    queryKey: salesKey,
    queryFn: ({ signal }) => repositories.pipeline.salesMonths(signal),
    staleTime: 0,
    retry: false,
  });
}
