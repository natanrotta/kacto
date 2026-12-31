import { searchTemplates } from "../../utils/templateForm";
import { useDebounce } from "@/shared/hooks/useDebounce";
import {
  keepPreviousData,
  useInfiniteQuery,
  useQuery,
} from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
/** The account's templates, the most recently edited first. */
export function useEmailTemplatesQuery(
  search = "",
  {
    enabled = true,
    retainRows = false,
  }: { enabled?: boolean; retainRows?: boolean } = {},
) {
  const term = useDebounce(search.trim(), 250);
  return useInfiniteQuery({
    queryKey: [...queryKeys.emailMarketing.templates(), "pages", term],
    initialPageParam: null as string | null,
    enabled,
    placeholderData: retainRows ? keepPreviousData : undefined,
    queryFn: async ({ signal, pageParam }) => {
      const result = await repositories.emailTemplates.list(signal, {
        ...(term && { search: term }),
        ...(pageParam && { cursor: pageParam }),
      });
      if (!Array.isArray(result)) return result;
      const items = searchTemplates(result, term);
      return { items, meta: { nextCursor: null } };
    },
    getNextPageParam: (page) => page.meta.nextCursor,
    select: ({ pages }) => [
      ...new Map(
        pages.flatMap((p) => p.items).map((item) => [item.id, item]),
      ).values(),
    ],
  });
}

export function useEmailTemplateQuery(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.emailMarketing.template(id ?? ""),
    queryFn: ({ signal }) =>
      repositories.emailTemplates.getById(id as string, signal),
    enabled: Boolean(id),
  });
}
