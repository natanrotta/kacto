import { INFINITE_PAGE_SIZE } from "@kacto/shared-types";
import { nextPage } from "@/core/query/pagination";
import { useCallback, useEffect, useRef } from "react";
import {
  useInfiniteQuery,
  useQuery,
  useQueryClient,
  type QueryClient,
} from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { AppError } from "@/core/errors/AppError";
import { queryKeys } from "@/core/query/queryKeys";

import { useLiveEvents } from "@/shared/hooks/useLiveEvents";
import type { ContactImport } from "@/modules/contacts/domain/entities/ContactImport";

/** While one runs, it is read again this often: the live stream may be down. */
export const CONTACT_IMPORT_POLL_MS = 2_500;

const HISTORY_PAGE_SIZE = INFINITE_PAGE_SIZE;

export const CURRENT = queryKeys.contactImports.current();

export const isContactImportRunning = (
  item: Pick<ContactImport, "status"> | null | undefined,
): boolean => item?.status === "PROCESSING";

/**
 * The one running, or, when none runs, the one this tab followed as it ended
 * (so the widget can tell how it went until it lets it go).
 */
async function readCurrent(
  queryClient: QueryClient,
  signal: AbortSignal,
): Promise<ContactImport | null> {
  const active = await repositories.contactImports.active(signal);
  if (active) return active;
  const known = queryClient.getQueryData<ContactImport | null>(CURRENT);
  if (!known || !isContactImportRunning(known)) return known ?? null;
  try {
    return await repositories.contactImports.get(known.id, signal);
  } catch (error) {
    // Gone (removed meanwhile): nothing to follow. Anything else keeps what
    // the cache had, to read again on the next turn.
    if (error instanceof AppError && error.statusCode === 404) return null;
    throw error;
  }
}

/** The contacts (and the tags the file brought) are read again. */
export function refreshImported(queryClient: QueryClient) {
  void queryClient.invalidateQueries({ queryKey: queryKeys.contacts.all });
  void queryClient.invalidateQueries({ queryKey: queryKeys.tags.all });
  void queryClient.invalidateQueries({
    queryKey: queryKeys.contactImports.history(),
  });
}

const currentQuery = (queryClient: QueryClient) => ({
  queryKey: CURRENT,
  queryFn: ({ signal }: { signal: AbortSignal }) =>
    readCurrent(queryClient, signal),
  refetchInterval: (query: { state: { data?: ContactImport | null } }) =>
    isContactImportRunning(query.state.data) ? CONTACT_IMPORT_POLL_MS : false,
  refetchOnWindowFocus: false,
});

/** The import of contacts the screens follow (see `useContactImportSync`). */
export function useCurrentContactImportQuery() {
  const queryClient = useQueryClient();
  const query = useQuery(currentQuery(queryClient));

  /** The widget lets an ended import go. */
  const dismiss = useCallback(
    () => queryClient.setQueryData<ContactImport | null>(CURRENT, null),
    [queryClient],
  );

  return { current: query.data ?? null, isLoading: query.isLoading, dismiss };
}

/**
 * Keeps the followed import current, mounted once (the widget): the live
 * stream carries its numbers (`contact_import.progress`), and it is read
 * again every few seconds while it runs. Once it ends it is read whole (the
 * event has no reason of a failure) and the contacts are read again.
 */
export function useContactImportSync() {
  const queryClient = useQueryClient();
  const { current } = useCurrentContactImportQuery();

  useLiveEvents({
    onEvent: (event) => {
      if (event.type !== "contact_import.progress" || !event.contactImport) {
        return;
      }
      const progress = event.contactImport;
      const known = queryClient.getQueryData<ContactImport | null>(CURRENT);
      if (known?.id !== progress.id) {
        // Started in another tab: read it whole.
        if (isContactImportRunning(progress)) {
          void queryClient.invalidateQueries({ queryKey: CURRENT });
        }
        return;
      }
      queryClient.setQueryData<ContactImport | null>(CURRENT, {
        ...known,
        ...progress,
      });
      if (!isContactImportRunning(progress)) {
        void repositories.contactImports
          .get(progress.id)
          .then((ended) =>
            queryClient.setQueryData<ContactImport | null>(CURRENT, (now) =>
              now?.id === ended.id ? ended : now,
            ),
          )
          .catch(() => undefined);
      }
    },
    onResync: () => void queryClient.invalidateQueries({ queryKey: CURRENT }),
  });

  // The end of one this tab watched run: what it imported shows.
  const wasRunning = useRef<string | null>(null);
  useEffect(() => {
    if (isContactImportRunning(current)) {
      wasRunning.current = current?.id ?? null;
      return;
    }
    if (current && wasRunning.current === current.id) {
      wasRunning.current = null;
      refreshImported(queryClient);
    }
  }, [current, queryClient]);
}

/** The imports that started, 20 at a time. */
export function useContactImportHistoryInfiniteQuery(enabled = true) {
  const query = useInfiniteQuery({
    queryKey: queryKeys.contactImports.history(),
    queryFn: ({ pageParam, signal }) =>
      repositories.contactImports.list(
        {
          ...(pageParam ? { cursor: pageParam } : {}),
          limit: HISTORY_PAGE_SIZE,
        },
        signal,
      ),
    initialPageParam: null as string | null,
    getNextPageParam: (page, _pages, _previous, seen) =>
      nextPage({ items: page.imports, nextCursor: page.nextCursor }, seen),
    enabled,
  });
  const imports = query.data?.pages.flatMap((page) => page.imports) ?? [];
  return { ...query, imports };
}
