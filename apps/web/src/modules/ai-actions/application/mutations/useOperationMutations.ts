import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { OperationInput } from "@pingo/shared-types";
import { repositories } from "@/core/di/repositories";

import { useErrorHandler } from "@/core/query/useErrorHandler";
import { key } from "@/modules/ai-actions/application/queries/useOperation";

export function useOperationChangeMutation() {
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
