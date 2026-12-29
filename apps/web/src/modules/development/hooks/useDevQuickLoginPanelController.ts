import { useTranslation } from "react-i18next";
import type { DevUserListItemDTO } from "@pingo/shared-types";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";

import { useDevQuickLoginQuery } from "@/modules/development/application/queries/useDevQuickLogin";

import { STORAGE_KEYS } from "@/shared/constants/storageKeys";
import { useNotify } from "@/shared/hooks/useNotify";

export function useDevQuickLoginPanelController() {
  const { t } = useTranslation("auth");
  const { showError } = useNotify();
  const { users, isLoading, isError, refetch, impersonate, impersonatingId } =
    useDevQuickLoginQuery();

  const handleSelect = async (user: DevUserListItemDTO) => {
    try {
      await impersonate(user.id);
      // A sign-up left half-way would make AuthContext skip `/auth/me`.
      sessionStorage.removeItem(STORAGE_KEYS.emailVerifyToken);
      // Full reload, so AuthContext starts again from the new session cookie.
      window.location.assign(ROUTE_PATHS.home);
    } catch {
      showError(undefined, t("signIn.devLogin.signInError"));
    }
  };
  return {
    t,
    users,
    isLoading,
    isError,
    refetch,
    impersonatingId,
    handleSelect,
  };
}
