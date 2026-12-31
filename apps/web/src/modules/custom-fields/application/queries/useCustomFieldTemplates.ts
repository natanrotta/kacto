import {
  type QueryClient,
  useQuery,
  useInfiniteQuery,
  keepPreviousData,
  useQueryClient,
} from "@tanstack/react-query";
import { AppError } from "@/core/errors/AppError";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

import type {
  CustomFieldTemplateDetail,
  CustomFieldType,
} from "@/modules/custom-fields/domain/entities/CustomField";

/** Active templates and any archived ones already mapped in this webhook. `isFresh` reads them again when the
 *  user comes back to the tab. */
export function useCustomFieldTemplatesQuery({
  enabled = true,
  isFresh = false,
  include = [],
}: { enabled?: boolean; isFresh?: boolean; include?: string[] } = {}) {
  return useQuery({
    queryKey: [...queryKeys.customFields.templates(), "active", include],
    queryFn: ({ signal }) =>
      repositories.customFields.listTemplates(signal, include),
    enabled,
    refetchOnWindowFocus: isFresh ? "always" : false,
  });
}

export function useTemplatePages(
  state: "active" | "archived",
  term: string,
  fieldType?: CustomFieldType,
) {
  return useInfiniteQuery({
    queryKey: [
      ...queryKeys.customFields.templates(),
      "pages",
      state,
      term,
      fieldType,
    ],
    initialPageParam: null as string | null,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal, pageParam }) => {
      const result = await repositories.customFields.templatePage(signal, {
        state,
        ...(fieldType && { fieldType }),
        ...(pageParam && { cursor: pageParam }),
        ...(term && { search: term }),
      });
      if (!Array.isArray(result)) return result;
      return {
        items: result.filter((t) => t.isArchived === (state === "archived")),
        meta: { nextCursor: null },
      };
    },
    getNextPageParam: (page) => page.meta.nextCursor,
    select: ({ pages }) => [
      ...new Map(
        pages.flatMap((page) => page.items).map((item) => [item.id, item]),
      ).values(),
    ],
  });
}

/** One template and how much it is used, read each time it is opened: an old
 *  version of it cannot be saved. */
export function useCustomFieldTemplateQuery(id: string | null) {
  return useQuery({
    queryKey: queryKeys.customFields.template(id ?? ""),
    queryFn: ({ signal }) => repositories.customFields.getTemplate(id!, signal),
    enabled: id !== null,
    staleTime: 0,
    gcTime: 0,
  });
}

const ROLLOUT_POLL_MS = 3_000;

const isGone = (error: unknown) =>
  error instanceof AppError && error.statusCode === 404;

/** The template on screen, followed while its changes go to the records that
 *  have it: how many are left, and how it ends. */
export function useTemplateProgressQuery(
  template: CustomFieldTemplateDetail | null,
): CustomFieldTemplateDetail | null {
  const queryClient = useQueryClient();
  const id = template?.id ?? "";
  const isRunning = template?.rollout === "RUNNING";
  const { data, error } = useQuery({
    queryKey: queryKeys.customFields.progress(id),
    queryFn: async ({ signal }) => {
      const read = await repositories.customFields.getTemplate(id, signal);
      if (read.rollout !== "RUNNING")
        void queryClient.invalidateQueries({
          queryKey: queryKeys.customFields.records(),
        });
      return read;
    },
    enabled: isRunning,
    staleTime: 0,
    refetchInterval: ({ state }) =>
      !isGone(state.error) && (!state.data || state.data.rollout === "RUNNING")
        ? ROLLOUT_POLL_MS
        : false,
  });
  // Deleted by somebody else meanwhile: nothing is on its way anymore.
  if (isRunning && isGone(error)) return { ...template, rollout: null };
  return isRunning && data ? data : template;
}

/** The records show the templates too. */
export function invalidateTemplates(queryClient: QueryClient) {
  void queryClient.invalidateQueries({
    predicate: (query) => Boolean(query.meta?.fieldFilter),
  });
  void queryClient.invalidateQueries({
    queryKey: queryKeys.customFields.records(),
  });
  return queryClient.invalidateQueries({
    queryKey: queryKeys.customFields.templates(),
  });
}

/** A creation refused by its custom fields was filled from an old list. */
export function refreshRefusedTemplates(
  queryClient: QueryClient,
  error: unknown,
) {
  if (error instanceof AppError && error.code.startsWith("CUSTOM_FIELD"))
    void invalidateTemplates(queryClient);
}
