import type { EventOperationsFilter } from "@kacto/shared-types";
import { useQuery } from "@tanstack/react-query";

import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { STALE_TIMES } from "@/core/query/staleTimes";

/** The account's webhooks. Kacto CRM pauses one and counts its failures on its
 *  own, so the list is read again while it is open. */
export function useAccountWebhooksQuery() {
  return useQuery({
    queryKey: queryKeys.accountWebhooks.list(),
    queryFn: ({ signal }) => repositories.accountWebhooks.list(signal),
    staleTime: STALE_TIMES.volatile,
    refetchInterval: STALE_TIMES.subscription,
  });
}

/** What a webhook never took, the newest first; none read with no id. */
export function useFailedDeliveriesQuery(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.accountWebhooks.failed(id ?? ""),
    queryFn: ({ signal }) =>
      repositories.accountWebhooks.listFailed(id ?? "", signal),
    enabled: Boolean(id),
    staleTime: STALE_TIMES.volatile,
    refetchOnMount: "always",
  });
}

export function useEventOperationsQuery(
  account: string,
  filter: EventOperationsFilter,
) {
  return useQuery({
    queryKey: queryKeys.accountWebhooks.operations(account, filter),
    queryFn: ({ signal }) =>
      repositories.accountWebhooks.operations(filter, signal),
    staleTime: STALE_TIMES.volatile,
    refetchInterval:
      filter.before || (filter.view === "history" && filter.eventId)
        ? false
        : 15000,
    refetchOnReconnect: "always",
    gcTime: 0,
  });
}
