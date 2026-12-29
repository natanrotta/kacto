import { useCallback, useState } from "react";

import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";

import type { OAuthGrant } from "@/modules/account/domain/entities/OAuth";
import { useOAuthGrantsQuery } from "@/modules/account/application/queries/useOAuth";
import { useRevokeOAuthGrantMutation } from "@/modules/account/application/mutations/useOAuthMutations";

export function useOAuthGrantsPanelController() {
  const { t } = useTranslation("settings");
  const { showSuccess } = useNotify();
  const grantsQuery = useOAuthGrantsQuery();
  const revokeGrant = useRevokeOAuthGrantMutation();
  const [revoking, setRevoking] = useState<OAuthGrant | null>(null);

  const closeRevoke = useCallback(() => setRevoking(null), []);
  const confirmRevoke = useCallback(() => {
    if (!revoking) return;
    revokeGrant.mutate(revoking.id, {
      onSuccess: () => {
        setRevoking(null);
        showSuccess(t("oauthGrant.revoked"));
      },
    });
  }, [revoking, revokeGrant, showSuccess, t]);
  return {
    t,
    grantsQuery,
    revokeGrant,
    revoking,
    setRevoking,
    closeRevoke,
    confirmRevoke,
  };
}
