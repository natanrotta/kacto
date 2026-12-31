import { useKnowledgeMutations } from "../mutations/useKnowledgeMutations";
import { useDebounce } from "@/shared/hooks/useDebounce";
import { useState } from "react";
import { partialMatchKey, useQuery } from "@tanstack/react-query";
import type { KnowledgeFile, NumberedCollection } from "@kacto/shared-types";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

export function useKnowledgeQuery(account: string) {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const debounced = useDebounce(search.trim(), 300);
  const term = search.trim() ? debounced : "";
  function changeSearch(value: string) {
    setPage(1);
    setSearch(value);
  }
  const queryKey = queryKeys.knowledge.list(account);
  const files = useQuery({
    enabled: !!account && term === search.trim(),
    queryKey: [...queryKey, page, term],
    queryFn: ({ signal }) => repositories.knowledge.list(page, signal, term),
    placeholderData: (data, previous) =>
      previous && partialMatchKey(previous.queryKey, queryKey)
        ? data
        : undefined,
    select: ({ data, meta }): NumberedCollection<KnowledgeFile> => ({
      items: data,
      page: meta.page,
      pageSize: meta.limit,
      total: meta.total,
      totalPages: meta.totalPages,
    }),
    refetchInterval: ({ state }) =>
      state.data?.data.some(
        (file) => file.status === "pending" || file.status === "processing",
      )
        ? 2500
        : false,
  });
  const { save, remove, retry, download } = useKnowledgeMutations(
    account,
    term,
    changeSearch,
    () => {
      if (files.data?.items.length === 1 && page > 1) setPage(page - 1);
    },
  );
  return {
    files,
    save,
    remove,
    retry,
    download,
    page,
    setPage,
    search,
    changeSearch,
    term,
  };
}
