import { useQuery } from "@tanstack/react-query";

import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

export function useBrandingQuery(account: string) {
  return useQuery({
    queryKey: queryKeys.account.branding(account),
    queryFn: ({ signal }) => repositories.account.getBranding(account, signal),
    enabled: !!account,
    refetchOnWindowFocus: true,
  });
}
