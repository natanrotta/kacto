import { useQuery } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { STALE_TIMES } from "@/core/query/staleTimes";

/** What Meta's console needs from this server, and whether it has a Meta app. */
export function useOfficialSetupQuery(enabled = true) {
  return useQuery({
    queryKey: queryKeys.devices.officialSetup(),
    queryFn: ({ signal }) => repositories.devices.getOfficialSetup(signal),
    enabled,
    staleTime: STALE_TIMES.reference,
  });
}
