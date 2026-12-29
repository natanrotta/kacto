import { useMutation, useQueryClient } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";

export function useChatNoteMutation(chatId: string) {
  const client = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: async (
      input: { body: string; id?: string } | { removeId: string },
    ) => {
      if ("removeId" in input)
        await repositories.conversations.removeNote(chatId, input.removeId);
      else
        await repositories.conversations.saveNote(chatId, input.body, input.id);
    },
    onSuccess: () =>
      client.invalidateQueries({
        queryKey: queryKeys.conversations.notes(chatId),
      }),
    onError: (error) => handleError(error),
  });
}
