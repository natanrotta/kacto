import {
  partialMatchKey,
  useInfiniteQuery,
  useQuery,
} from "@tanstack/react-query";
import type { TrashListDTO, TrashRefDTO } from "@kacto/shared-types";
import { nextPage } from "@/core/query/pagination";
import { queryKeys } from "@/core/query/queryKeys";
import { trash } from "../../infrastructure/repositories/trash";

export function useTrash(
  scope: string,
  { entity, ...filters }: Omit<TrashListDTO, "cursor">,
  target: TrashRefDTO | null,
) {
  const queryKey = queryKeys.trash.list(scope, entity);
  const list = useInfiniteQuery({
    queryKey: [...queryKey, filters],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      trash.list(
        { entity, ...filters, ...(pageParam ? { cursor: pageParam } : {}) },
        signal,
      ),
    placeholderData: (data, previous) =>
      previous && partialMatchKey(previous.queryKey, queryKey)
        ? data
        : undefined,
    getNextPageParam: (page, _, __, seen) =>
      nextPage({ items: page.items, nextCursor: page.next }, seen),
    refetchOnWindowFocus: "always",
    staleTime: 0,
    gcTime: 0,
  });
  const preview = useQuery({
    queryKey: queryKeys.trash.preview(scope, target),
    enabled: !!target,
    queryFn: ({ signal }) => trash.preview(target!, signal),
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
  });
  return { list, preview };
}
