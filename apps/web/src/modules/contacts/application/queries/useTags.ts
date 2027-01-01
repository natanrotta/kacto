import { usePickerPages } from "@/core/query/usePickerPages";
import { useQuery, useQueryClient, queryOptions } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

/** Every tag of the account, with how many contacts have it. */
const tagsQuery = queryOptions({
  queryKey: queryKeys.tags.list(),
  queryFn: ({ signal }) => repositories.tags.list(signal),
});
export function useTagsQuery(enabled = true) {
  return useQuery({ ...tagsQuery, enabled });
}

export function useRefreshTags() {
  const client = useQueryClient();
  return () => client.fetchQuery({ ...tagsQuery, staleTime: 0 });
}

/** The tags a picker lists, by label, searched on the server, 20 at a time. */
export function useTagsInfiniteQuery(search: string, enabled = true) {
  return usePickerPages({
    search,
    enabled,
    queryKey: queryKeys.tags.page(search),
    read: (input, signal) => repositories.tags.page(input, signal),
    items: (page) => page.tags,
  });
}
