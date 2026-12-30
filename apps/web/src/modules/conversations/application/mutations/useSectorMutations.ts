import { refreshInboxChats } from "../queries/inboxQueries";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { SectorInputDTO } from "@kacto/shared-types";
import { AppError } from "@/core/errors/AppError";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";

export function useSectorMutations() {
  const client = useQueryClient();
  const { handleError } = useErrorHandler();
  const refresh = () =>
    client.invalidateQueries({
      queryKey: queryKeys.conversations.sectors(),
    });
  const refreshChats = () =>
    client.invalidateQueries({ queryKey: queryKeys.conversations.allChats() });
  const save = useMutation({
    mutationFn: ({ input, id }: { input: SectorInputDTO; id?: string }) =>
      repositories.sectors.save(input, id),
    onSuccess: (_, { id }) => Promise.all([refresh(), id && refreshChats()]),
    onError: (error) => {
      if (!(error instanceof AppError && error.statusCode === 409))
        handleError(error);
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => repositories.sectors.remove(id),
    onSuccess: () => Promise.all([refresh(), refreshChats()]),
    onError: (e) => handleError(e),
  });
  return {
    save,
    remove,
    conflict: save.error instanceof AppError && save.error.statusCode === 409,
  };
}

export function useAssignSector() {
  const client = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: ({
      chatId,
      sectorId,
    }: {
      chatId: string;
      sectorId: string | null;
    }) => repositories.sectors.assign(chatId, { sectorId }),
    onError: (e) => {
      handleError(e);
      void client.invalidateQueries({
        queryKey: queryKeys.conversations.sectors(),
      });
    },
    onSettled: (_data, _error, { chatId }) =>
      refreshInboxChats(client, [chatId]),
  });
}
