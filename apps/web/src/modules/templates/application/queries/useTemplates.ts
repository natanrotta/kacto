import {
  partialMatchKey,
  useInfiniteQuery,
  type InfiniteData,
  useQueryClient,
} from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

import type {
  AccountTemplateCatalog,
  TemplateFilters,
} from "@/modules/templates/domain/entities/Template";

/** The templates of a device. */
export function useTemplatesQuery(
  deviceId: string,
  enabled = true,
  search = "",
  id?: string,
) {
  return useInfiniteQuery({
    queryKey: [...queryKeys.templates.list(deviceId), search, id ?? null],
    initialPageParam: null as string | null,
    queryFn: ({ signal, pageParam }) =>
      repositories.templates.list(deviceId, signal, {
        ...(id && { id }),
        ...(search && { search }),
        ...(pageParam && { cursor: pageParam }),
      }),
    enabled: enabled && Boolean(deviceId),
    getNextPageParam: (page) => page.nextCursor,
    select: ({ pages }) => ({
      templates: [
        ...new Map(
          pages
            .flatMap((page) => page.templates)
            .map((template) => [template.id, template]),
        ).values(),
      ],
    }),
  });
}

/** The templates of every official device, or of the WABA of one, with their
 *  sends. */
export function useAccountTemplatesQuery(
  deviceId: string | null,
  enabled = true,
  filters: TemplateFilters = {},
) {
  const queryClient = useQueryClient();
  const key = [...queryKeys.templates.account(deviceId), filters];
  return useInfiniteQuery({
    initialPageParam: null as string | null,
    getNextPageParam: (page: AccountTemplateCatalog) => page.nextCursor,
    select: ({ pages }) => ({
      ...pages[0]!,
      templates: [
        ...new Map(
          pages.flatMap((page) => page.templates).map((row) => [row.id, row]),
        ).values(),
      ],
      nextCursor: pages[pages.length - 1]?.nextCursor,
    }),
    refetchInterval: (query) =>
      query.state.data?.pages[0]?.sync?.status === "PENDING" ? 3000 : false,
    queryKey: key,
    placeholderData: (data, previous) =>
      previous &&
      partialMatchKey(previous.queryKey, queryKeys.templates.account(deviceId))
        ? data
        : undefined,
    queryFn: async ({ signal, pageParam }) => {
      const result = Object.keys(filters).length
        ? await repositories.templates.listForAccount(
            deviceId,
            signal,
            pageParam ?? undefined,
            filters,
          )
        : await repositories.templates.listForAccount(
            deviceId,
            signal,
            ...(pageParam ? ([pageParam] as const) : ([] as const)),
          );
      if (
        result.sync?.status !== "PENDING" &&
        queryClient.getQueryData<InfiniteData<AccountTemplateCatalog>>(key)
          ?.pages[0]?.sync?.status === "PENDING"
      ) {
        void queryClient.invalidateQueries({
          queryKey: [...queryKeys.templates.all, "list"],
        });
      }
      return result;
    },
    enabled,
  });
}
