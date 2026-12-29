import { useMutation, useQueryClient } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";
import type { OAuthConsentDecisionInput } from "@/modules/account/domain/entities/OAuth";

/** Approves or denies. The page follows the answer out of the dashboard. */
export function useDecideOAuthConsentMutation() {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (input: OAuthConsentDecisionInput) =>
      repositories.account.decideOAuthConsent(input),
    // The answer carries the authorization code: never kept.
    gcTime: 0,
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.account.oauthGrants(),
      }),
    onError: (error) => handleError(error),
  });
}

export function useRevokeOAuthGrantMutation() {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (id: string) => repositories.account.revokeOAuthGrant(id),
    // Also on an error: it may have been revoked elsewhere.
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: queryKeys.account.oauthGrants(),
      }),
    onError: (error) => handleError(error),
  });
}
