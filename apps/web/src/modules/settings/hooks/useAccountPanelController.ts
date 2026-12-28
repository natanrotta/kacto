import { useTranslation } from "react-i18next";

import { useBrandingQuery } from "@/modules/account";

export function useAccountPanelController({ account }: { account: string }) {
  const { t } = useTranslation("settings");
  const query = useBrandingQuery(account);
  return { account, t, query };
}
