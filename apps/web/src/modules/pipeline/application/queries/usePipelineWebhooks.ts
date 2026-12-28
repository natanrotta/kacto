import { useQuery } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { STALE_TIMES } from "@/core/query/staleTimes";

/** The origin's inbound webhooks; none read with no id. Submissions arrive
 *  from outside, so the counts are read again each time the modal opens and
 *  every half minute while it is open. */
export function usePipelineWebhooksQuery(pipelineId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.pipeline.webhooks(pipelineId ?? ""),
    queryFn: ({ signal }) =>
      repositories.pipeline.listWebhooks(pipelineId ?? "", signal),
    enabled: Boolean(pipelineId),
    staleTime: STALE_TIMES.volatile,
    refetchOnMount: "always",
    refetchInterval: STALE_TIMES.subscription,
  });
}

/** Whom a webhook can give its leads to; read only for an ADMIN, the only one
 *  who chooses. */
export function useWebhookAssigneesQuery(isEnabled: boolean) {
  return useQuery({
    queryKey: queryKeys.pipeline.webhookAssignees(),
    queryFn: ({ signal }) => repositories.pipeline.listWebhookAssignees(signal),
    enabled: isEnabled,
    staleTime: STALE_TIMES.volatile,
  });
}
