import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { KnowledgeFile } from "@pingo/shared-types";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";
import { downloadBlob } from "@/shared/utils/download";

export function useKnowledge(account: string) {
  const [page, setPage] = useState(1);
  const client = useQueryClient();
  const queryKey = queryKeys.knowledge.list(account);
  const { handleError } = useErrorHandler();
  const onError = (error: unknown) => handleError(error);
  const onSettled = () => client.invalidateQueries({ queryKey });
  const files = useQuery({
    queryKey: [...queryKey, page],
    queryFn: ({ signal }) => repositories.knowledge.list(page, signal),
    refetchInterval: ({ state }) =>
      state.data?.data.some(
        (file) => file.status === "pending" || file.status === "processing",
      )
        ? 2500
        : false,
  });
  const save = useMutation({
    mutationFn: ({ file, id }: { file: File; id?: string }) =>
      repositories.knowledge.save(file, id),
    gcTime: 0,
    onSuccess: (_, variables) => {
      if (!variables.id) setPage(1);
    },
    onError,
    onSettled,
  });
  const remove = useMutation({
    mutationFn: repositories.knowledge.remove,
    onSuccess: () => {
      if (files.data?.data.length === 1 && page > 1) setPage(page - 1);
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
  return { files, save, remove, retry, download, page, setPage };
}

export function useKnowledgeSearch() {
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: repositories.knowledge.search,
    gcTime: 0,
    retry: false,
    onError: (error) => handleError(error),
  });
}
