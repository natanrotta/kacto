import { useQuery } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

/** The account's active API tokens. */
export function useApiTokensQuery() {
  return useQuery({
    queryKey: queryKeys.account.apiTokens(),
    queryFn: ({ signal }) => repositories.account.listApiTokens(signal),
  });
}
