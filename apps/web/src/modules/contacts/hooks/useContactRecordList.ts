import type { useContactDealsInfiniteQuery } from "../application/queries/useContactDeals";
import type { useContactEventsQuery } from "../application/queries/useContactEvents";
import { retryDeadline } from "@/core/errors/AppError";
import { useRetryBlocked } from "@/shared/hooks/useRetryBlocked";
import { useLoadingPhase } from "@/design-system/motion";

export type ContactRecordQuery =
  | ReturnType<typeof useContactDealsInfiniteQuery>
  | ReturnType<typeof useContactEventsQuery>;

export function useContactRecordList(query: ContactRecordQuery) {
  const phase = useLoadingPhase(query.isPending);
  const blocked = useRetryBlocked(retryDeadline(query));
  const more = query.hasNextPage &&
    !query.isRefetchError && {
      failed: query.isFetchNextPageError,
      retryAt: retryDeadline(query),
      isLoading: query.isFetching,
      onLoadMore: () => void query.fetchNextPage({ cancelRefetch: false }),
    };
  const retry = {
    onRetry: () => void query.refetch(),
    disabled: blocked || query.isFetching,
  };
  return { phase, more, retry };
}
