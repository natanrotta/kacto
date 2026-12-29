import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { AppError } from "@/core/errors/AppError";
import type { PipelineGroupWithPipelines } from "../../domain/entities/Pipeline";

export function usePipelineNavigation(search = "", enabled = true) {
  const client = useQueryClient();
  const queryKey = [...queryKeys.pipeline.groups(), "navigation", search];
  const query = useInfiniteQuery({
    queryKey,
    enabled,
    retry: false,
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) =>
      repositories.pipeline.listGroups(signal, {
        ...(search && { search }),
        ...(pageParam && { cursor: pageParam }),
      }),
    getNextPageParam: (page) => page.meta.nextCursor,
    select: ({ pages }) => {
      const groups = new Map<string, PipelineGroupWithPipelines>();
      for (const page of pages)
        for (const item of page.items) {
          const previous = groups.get(item.id);
          if (previous) previous.pipelines.push(...item.pipelines);
          else groups.set(item.id, { ...item, pipelines: [...item.pipelines] });
        }
      return [...groups.values()];
    },
  });
  const loadMore = async () => {
    if (query.isFetching || !query.hasNextPage) return;
    const next = await query.fetchNextPage({ cancelRefetch: false });
    if (next.error instanceof AppError && next.error.statusCode === 409)
      await client.resetQueries({ queryKey, exact: true });
  };
  return { ...query, loadMore };
}
