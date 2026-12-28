import { useMutation, useQueryClient } from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";
import type { AccountTemplateCatalog } from "@/modules/templates/domain/entities/Template";

/** Imports the templates from Meta: of the WABA of one device, or of every
 *  one. The request answers when the import ended. The device is a variable,
 *  and not from the closure: a running mutation gets the callbacks of the
 *  newest render, which can be about another filter. */
export function useSyncAccountTemplatesMutation() {
  const queryClient = useQueryClient();
  const { handleError } = useErrorHandler();
  return useMutation({
    mutationFn: (deviceId: string | null) =>
      repositories.templates.syncAccount(deviceId),
    onSuccess: async (sync, deviceId) => {
      const queryKey = queryKeys.templates.account(deviceId);
      // An answer from before the import would hide its result.
      await queryClient.cancelQueries({ queryKey });
      if (sync) {
        queryClient.setQueryData<AccountTemplateCatalog>(
          queryKey,
          (catalog) => catalog && { ...catalog, sync },
        );
      }
      // The other views have the same WABAs.
      return queryClient.invalidateQueries({
        queryKey: queryKeys.templates.all,
      });
    },
    onError: (error) => handleError(error),
  });
}
