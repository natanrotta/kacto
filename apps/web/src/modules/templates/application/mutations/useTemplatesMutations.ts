import {
  useMutation,
  type InfiniteData,
  useQueryClient,
} from "@tanstack/react-query";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";
import type { AccountTemplateCatalog } from "@/modules/templates/domain/entities/Template";

/** When dispatch is accepted, track the catalog for that device, even
 * if the user has switched filters while the request was pending. */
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
        queryClient.setQueriesData<InfiniteData<AccountTemplateCatalog>>(
          { queryKey },
          (catalog) =>
            catalog && {
              ...catalog,
              pages: catalog.pages.map((page) => ({ ...page, sync })),
            },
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
