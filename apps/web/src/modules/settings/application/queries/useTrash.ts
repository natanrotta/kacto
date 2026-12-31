import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import type { TrashEntity, TrashRefDTO } from "@kacto/shared-types";
import { queryKeys } from "@/core/query/queryKeys";
import { trash } from "../../infrastructure/repositories/trash";

export function useTrash(
  scope: string,
  entity: TrashEntity,
  target: TrashRefDTO | null,
) {
  const list = useInfiniteQuery({
    queryKey: [...queryKeys.trash, scope, entity],
    initialPageParam: null as string | null,
    queryFn: ({ pageParam, signal }) =>
      trash.list(
        { entity, ...(pageParam ? { cursor: pageParam } : {}) },
        signal,
      ),
    getNextPageParam: (page) => page.next,
    refetchOnWindowFocus: "always",
    staleTime: 0,
    gcTime: 0,
  });
  const preview = useQuery({
    queryKey: [...queryKeys.trash, scope, "preview", target],
    enabled: !!target,
    queryFn: ({ signal }) => trash.preview(target!, signal),
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
    retry: false,
  });
  return { list, preview };
}
