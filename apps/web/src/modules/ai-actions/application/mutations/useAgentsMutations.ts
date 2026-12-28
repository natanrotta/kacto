import { useMutation, useQueryClient } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

import { useErrorHandler } from "@/core/query/useErrorHandler";
import type {
  Agent,
  CreateAgentInput,
  UpdateAgentInput,
} from "@/modules/ai-actions/domain/entities/Agent";

/** Puts a saved agent in the cached list at once, then reads it again. */
function useAgentSaved() {
  const queryClient = useQueryClient();
  return (saved: Agent) => {
    queryClient.setQueryData<Agent[]>(
      queryKeys.aiActions.agents(),
      (current) => {
        if (!current) return current;
        return current.some(({ id }) => id === saved.id)
          ? current.map((agent) => (agent.id === saved.id ? saved : agent))
          : [...current, saved];
      },
    );
    return queryClient.invalidateQueries({
      queryKey: queryKeys.aiActions.agents(),
    });
  };
}

/** The result may carry the webhook's secret: show it once and drop it. */
export function useCreateAgentMutation() {
  const onSaved = useAgentSaved();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (input: CreateAgentInput) => repositories.agents.create(input),
    gcTime: 0,
    onSuccess: ({ agent }) => onSaved(agent),
    onError: (error) => handleError(error),
  });
}

export function useUpdateAgentMutation() {
  const onSaved = useAgentSaved();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: UpdateAgentInput }) =>
      repositories.agents.update(id, input),
    gcTime: 0,
    onSuccess: ({ agent }) => onSaved(agent),
    onError: (error) => handleError(error),
  });
}

export function useDeleteAgentMutation() {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (id: string) => repositories.agents.remove(id),
    // Also on an error: it may have been deleted elsewhere.
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.aiActions.agents(),
      }),
    onError: (error) => handleError(error),
  });
}
