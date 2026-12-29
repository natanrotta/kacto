import { usePickerPages } from "@/core/query/usePickerPages";
import { useQuery } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

/** Every tag of the account, with how many contacts have it. */
export function useTagsQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.tags.list(),
    queryFn: ({ signal }) => repositories.tags.list(signal),
    enabled,
  });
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
