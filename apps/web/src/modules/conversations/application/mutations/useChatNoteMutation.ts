import {
  isOlder,
  patchMessage,
  placeOf,
  type MessagesCache,
} from "../cache/messageCache";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";

export function useChatNoteMutation(chatId: string) {
  const client = useQueryClient();
  const { handleError } = useErrorHandler();
  const queryKey = queryKeys.conversations.messages(chatId);
  return useMutation({
    mutationFn: async (
      input: { body: string; id?: string } | { removeId: string },
    ) => {
      if ("removeId" in input) {
        await repositories.conversations.removeNote(chatId, input.removeId);
        return null;
      }
      return repositories.conversations.saveNote(chatId, input.body, input.id);
    },
    onSuccess: (message, input) => {
      client.setQueryData<MessagesCache>(queryKey, (data) => {
        if (!data) return data;
        const id = "removeId" in input ? input.removeId : input.id;
        if (id) return patchMessage(data, id, message);
        if (!message || placeOf(data, message.id)) return data;
        const [head, ...older] = data.pages;
        if (!head) return data;
        const messages = [message, ...head.messages].sort((a, b) =>
          isOlder(a, b) ? 1 : -1,
        );
        return { ...data, pages: [{ ...head, messages }, ...older] };
      });
    },
    onError: (error) => handleError(error),
  });
}
