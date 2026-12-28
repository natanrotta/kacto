import { useMutation, useQueryClient } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

import { useErrorHandler } from "@/core/query/useErrorHandler";

export function useResendAgentWorkMutation(agentId: string) {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (workId: string) =>
      repositories.agents.resendWork(agentId, workId),
    // Also on an error: it may have moved on.
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.aiActions.works(agentId),
      }),
    onError: (error) => handleError(error),
  });
}
