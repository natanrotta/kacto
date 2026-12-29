import { useTranslation } from "react-i18next";

import { useEmailConnectionQuery } from "@/modules/email-marketing/application/queries/useEmailConnection";

export function useEmailConnectionPanelController() {
  const { t } = useTranslation("emailMarketing");
  const { data: connection, isPending } = useEmailConnectionQuery();
  return { t, connection, isPending };
}
