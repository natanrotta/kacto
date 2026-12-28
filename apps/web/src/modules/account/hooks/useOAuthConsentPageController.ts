import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";

import { useTranslation } from "react-i18next";

import { useOAuthConsentPreviewQuery } from "@/modules/account/application/queries/useOAuth";
import { readAuthorizationParams } from "@/modules/account/utils/oauthRequest";

export function useOAuthConsentPageController() {
  const { t } = useTranslation("settings");
  const [search] = useSearchParams();
  const params = useMemo(() => readAuthorizationParams(search), [search]);
  const refusal = search.get("error");
  const previewQuery = useOAuthConsentPreviewQuery(params, refusal === null);
  return { t, params, refusal, previewQuery };
}
