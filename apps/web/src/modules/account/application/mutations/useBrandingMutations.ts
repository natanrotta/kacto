import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import type { AccountBrandingDTO } from "@pingo/shared-types";
import { repositories } from "@/core/di/repositories";
import { queryKeys } from "@/core/query/queryKeys";
import { useErrorHandler } from "@/core/query/useErrorHandler";
import { useNotify } from "@/shared/hooks/useNotify";

export function useSaveBrandingMutation(account: string) {
  const cache = useQueryClient();
  const { handleError } = useErrorHandler();
  const { showSuccess } = useNotify();
  const { t } = useTranslation("settings");
  return useMutation({
    mutationFn: (draft: AccountBrandingDTO) =>
      repositories.account.saveBranding(account, draft),
    onSuccess: async (data) => {
      const queryKey = queryKeys.account.branding(account);
      await cache.cancelQueries({ queryKey });
      cache.setQueryData(queryKey, data);
      showSuccess(t("branding.saved"));
    },
    onError: (error) => handleError(error, t("branding.saveError")),
  });
}
