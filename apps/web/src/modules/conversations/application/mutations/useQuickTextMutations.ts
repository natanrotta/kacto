import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { QuickTextInputDTO } from "@kacto/shared-types";
import { AppError } from "@/core/errors/AppError";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";

export function useQuickTextMutations() {
  const client = useQueryClient();
  const { handleError } = useErrorHandler();
  const refresh = () =>
    client.invalidateQueries({
      queryKey: queryKeys.conversations.quickTexts(),
    });
  const save = useMutation({
    mutationFn: ({ input, id }: { input: QuickTextInputDTO; id?: string }) =>
      repositories.quickTexts.save(input, id),
    onSuccess: refresh,
    onError: (error) => {
      if (!(error instanceof AppError && error.statusCode === 409))
        handleError(error);
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => repositories.quickTexts.remove(id),
    onSuccess: refresh,
    onError: (e) => handleError(e),
  });
  return {
    save,
    remove,
    conflict: save.error instanceof AppError && save.error.statusCode === 409,
  };
}
