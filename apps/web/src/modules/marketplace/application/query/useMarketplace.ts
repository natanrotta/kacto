import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ErrorCodes } from "@pingo/shared-types";
import { repositories } from "@/core/di/repositories";
import { AppError } from "@/core/errors/AppError";
import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";
import type { ApplyModelInput } from "@/modules/marketplace/domain/entities/MarketplaceModel";

/** Every model the user can apply. */
export function useMarketplaceModels() {
  return useQuery({
    queryKey: queryKeys.marketplace.list(),
    queryFn: async ({ signal }) =>
      (await repositories.marketplace.list(signal)).models,
  });
}

/** One model and what applying it would do. Never from the cache: the account
 *  may have changed since the last time it was opened. */
export function useMarketplaceModel(key: string) {
  return useQuery({
    queryKey: queryKeys.marketplace.detail(key),
    queryFn: ({ signal }) => repositories.marketplace.get(key, signal),
    staleTime: 0,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
}

const NAME_TAKEN: string[] = [
  ErrorCodes.PIPELINE_NAME_TAKEN,
  ErrorCodes.CUSTOM_FIELD_TEMPLATE_NAME_TAKEN,
  ErrorCodes.EMAIL_TEMPLATE_NAME_TAKEN,
  ErrorCodes.AGENT_NAME_TAKEN,
];

/** The modal says it beside the field, not in a toast. */
export const isNameTaken = (error: unknown) =>
  error instanceof AppError && NAME_TAKEN.includes(error.code);

export function useUninstallMarketplaceModel(key: string) {
  const client = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: () => repositories.marketplace.uninstall(key),
    onError: (error) => handleError(error),
    onSettled: () =>
      client.invalidateQueries({ queryKey: queryKeys.marketplace.list() }),
  });
}

export function useApplyMarketplaceModel(key: string) {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (input: ApplyModelInput) =>
      repositories.marketplace.apply(key, input),
    onError: (error) => {
      if (isNameTaken(error)) return;
      handleError(error);
      // What was refused may be what the preview did not know (a limit).
      void queryClient.invalidateQueries({
        queryKey: queryKeys.marketplace.detail(key),
      });
    },
    // Also after a failure: the answer may be lost after it was applied.
    onSettled: () => {
      for (const queryKey of [
        queryKeys.tags.all,
        queryKeys.customFields.templates(),
        queryKeys.pipeline.groups(),
        queryKeys.pipeline.lostReasons(),
        queryKeys.emailMarketing.templates(),
        queryKeys.aiActions.agents(),
        queryKeys.marketplace.list(),
      ])
        void queryClient.invalidateQueries({ queryKey });
    },
  });
}
