import { useQuery } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { STALE_TIMES } from "@/core/query/staleTimes";

/** What Meta's console needs for Instagram, and whether this server has it. */
export function useInstagramSetupQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.devices.instagramSetup(),
    queryFn: ({ signal }) => repositories.devices.getInstagramSetup(signal),
    enabled,
    staleTime: STALE_TIMES.reference,
  });
}
