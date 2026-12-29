import { useAccountList } from "./useAccountList";
import { useQuery } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";

import type { OAuthAuthorizationParams } from "@/modules/account/domain/entities/OAuth";
import { authorizationRequestKey } from "@/modules/account/utils/oauthRequest";

/** What the consent screen shows: who asks, and the agents it can be. */
export function useOAuthConsentPreviewQuery(
  params: OAuthAuthorizationParams,
  enabled: boolean,
) {
  return useQuery({
    queryKey: queryKeys.account.oauthConsent(authorizationRequestKey(params)),
    queryFn: ({ signal }) =>
      repositories.account.previewOAuthConsent(params, signal),
    enabled,
    // A refused request stays refused: the screen says why.
    retry: false,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
}

/** The applications connected by OAuth. */
export function useOAuthGrantsQuery() {
  return useAccountList(queryKeys.account.oauthGrants(), (signal, cursor) =>
    repositories.account.listOAuthGrants(signal, cursor),
  );
}
