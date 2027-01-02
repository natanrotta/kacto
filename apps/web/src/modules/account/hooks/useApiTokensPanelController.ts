import { useCallback, useState } from "react";

import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";

import type { ApiToken } from "@/modules/account/domain/entities/ApiToken";
import { useApiTokensQuery } from "@/modules/account/application/queries/useApiTokens";
import { useRevokeApiTokenMutation } from "@/modules/account/application/mutations/useApiTokensMutations";

export interface AgentRef {
  id: string;
  name: string;
  color: number;
}

export interface ApiTokensPanelProps {
  section: "api" | "mcp";
  agents: AgentRef[];
  /** After a token is revoked, so nothing keeps showing its value. */
  onRevoked: (id: string) => void;
}
export function useApiTokensPanelController({
  agents,
  onRevoked,
}: ApiTokensPanelProps) {
  const { t } = useTranslation("settings");
  const { showSuccess } = useNotify();
  const tokensQuery = useApiTokensQuery();
  const revokeToken = useRevokeApiTokenMutation();
  const [revoking, setRevoking] = useState<ApiToken | null>(null);

  const closeRevoke = useCallback(() => setRevoking(null), []);
  const confirmRevoke = useCallback(() => {
    if (!revoking) return;
    const { id } = revoking;
    revokeToken.mutate(id, {
      onSuccess: () => {
        setRevoking(null);
        onRevoked(id);
        showSuccess(t("apiToken.revoked"));
      },
    });
  }, [revoking, revokeToken, onRevoked, showSuccess, t]);
  return {
    agents,
    t,
    tokensQuery,
    revokeToken,
    revoking,
    setRevoking,
    closeRevoke,
    confirmRevoke,
  };
}
