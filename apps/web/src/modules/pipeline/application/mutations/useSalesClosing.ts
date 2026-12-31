import { useMutation, useQueryClient } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { useErrorHandler } from "@/core/query/useErrorHandler";
import { salesKey } from "../queries/useSalesMonths";
export function useSalesClosing() {
  const cache = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (zone: string) => repositories.pipeline.startSalesClosing(zone),
    onSuccess: (data) => {
      cache.setQueryData(salesKey, data);
    },
    onError: (error) => handleError(error),
  });
}
