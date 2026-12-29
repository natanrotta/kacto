import { useAccountList } from "./useAccountList";

import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

/** The account's active API tokens. */
export function useApiTokensQuery() {
  return useAccountList(queryKeys.account.apiTokens(), (signal, cursor) =>
    repositories.account.listApiTokens(signal, cursor),
  );
}
