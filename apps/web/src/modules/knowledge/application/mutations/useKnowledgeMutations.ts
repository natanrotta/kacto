import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { KnowledgeFile } from "@kacto/shared-types";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";
import { downloadBlob } from "@/shared/utils/file/download";
export function useKnowledgeSearchMutation() {
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: repositories.knowledge.search,
    gcTime: 0,
    retry: false,
    onError: (error) => handleError(error),
  });
}
export function useKnowledgeMutations(
  account: string,
  term: string,
  changeSearch: (v: string) => void,
  onRemoved: () => void,
) {
  const client = useQueryClient();
  const queryKey = queryKeys.knowledge.list(account);
  const { handleError } = useErrorHandler();
  const onError = (error: unknown) => handleError(error);
  const onSettled = () => client.invalidateQueries({ queryKey });
  const save = useMutation({
    mutationFn: ({
      file,
      id,
      signal,
    }: {
      file: File;
      id?: string;
      signal: AbortSignal;
    }) => repositories.knowledge.save(file, id, signal),
    gcTime: 0,
    onSuccess: (_, variables) => {
      if (!variables.signal.aborted && (!variables.id || term))
        changeSearch("");
    },
    onError: (error, variables) => {
      if (!variables.signal.aborted) onError(error);
    },
    onSettled,
  });
  const remove = useMutation({
    mutationFn: repositories.knowledge.remove,
    onSuccess: () => {
      onRemoved();
    },
    onError,
    onSettled,
  });
  const retry = useMutation({
    mutationFn: repositories.knowledge.retry,
    onError,
    onSettled,
  });
  const download = useMutation({
    mutationFn: async (file: KnowledgeFile) =>
      downloadBlob(file.name, await repositories.knowledge.download(file.id)),
    onError,
  });

  return { save, remove, retry, download };
}
