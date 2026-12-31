import { useMutation, useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";
import { operations } from "../../infrastructure/repository";
export function useCancelBulk() {
  const client = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: operations.cancel,
    retry: false,
    onError: (e) => handleError(e),
    onSettled: () =>
      client.invalidateQueries({ queryKey: queryKeys.bulkOperations }),
  });
}
