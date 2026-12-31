import { useMutation, useQueryClient } from "@tanstack/react-query";

import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";

import type { ScheduledMessageDraft } from "@/modules/conversations/domain/entities/ScheduledMessage";

/** The list of the chat is read again after every change, a refused one too:
 *  the message may have been sent or canceled meanwhile. */
function useScheduledChange<TInput, TResult>(
  chatId: string,
  mutationFn: (input: TInput) => Promise<TResult>,
) {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn,
    onError: (error) => handleError(error),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({
          queryKey: queryKeys.conversations.accountScheduled(),
        }),
        queryClient.invalidateQueries({
          queryKey: queryKeys.conversations.scheduled(chatId),
          exact: true,
        }),
      ]),
  });
}

/** "Agendar mensagem": a text for the chat, at a time. */
export function useScheduleMessage(chatId: string) {
  return useScheduledChange(chatId, (draft: ScheduledMessageDraft) =>
    repositories.scheduledMessages.create(chatId, draft),
  );
}

/** Edits the text or moves the time of a scheduled message. */
export function useUpdateScheduledMessage(chatId: string) {
  return useScheduledChange(
    chatId,
    ({ id, ...draft }: Partial<ScheduledMessageDraft> & { id: string }) =>
      repositories.scheduledMessages.update(id, draft),
  );
}

/** "Cancelar agendamento". */
export function useCancelScheduledMessage(chatId: string) {
  return useScheduledChange(chatId, (id: string) =>
    repositories.scheduledMessages.cancel(id),
  );
}
