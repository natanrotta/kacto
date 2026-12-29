import { useCallback, useMemo, useState } from "react";
import { useDisclosure } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";
import { downloadJson } from "@/shared/utils/file/download";
import { useAgentsListQuery } from "@/modules/ai-actions";

import { type CreatedToken } from "@/modules/account/components/CreateApiTokenModal";
import { useApiStatusQuery } from "@/modules/account/application/queries/useApiStatus";
import { resolveApiEndpoints } from "@/modules/account/utils/apiUrl";
import { buildPostmanCollection } from "@/modules/account/utils/postmanCollection";

export function useApiPageController() {
  const { t } = useTranslation("settings");
  const { showSuccess } = useNotify();
  const endpoints = useMemo(() => resolveApiEndpoints(), []);
  const statusQuery = useApiStatusQuery();
  const agentsQuery = useAgentsListQuery();
  const agents = useMemo(
    () =>
      (agentsQuery.data ?? []).map(({ id, key, name, color }) => ({
        id,
        key,
        name,
        color,
      })),
    [agentsQuery.data],
  );
  const createModal = useDisclosure();
  // The token made on this screen fills the Conectar values until the screen
  // closes or the token is revoked; it is never stored anywhere.
  const [created, setCreated] = useState<CreatedToken | null>(null);

  const handleRevoked = useCallback(
    (id: string) =>
      setCreated((current) => (current?.id === id ? null : current)),
    [],
  );

  const handleDownloadCollection = useCallback(() => {
    downloadJson(
      "pingo-api.postman_collection.json",
      buildPostmanCollection(endpoints.rest),
    );
    showSuccess(t("apiPage.collection.success"));
  }, [endpoints.rest, showSuccess, t]);
  return {
    t,
    endpoints,
    statusQuery,
    agents,
    createModal,
    created,
    setCreated,
    handleRevoked,
    handleDownloadCollection,
  };
}
