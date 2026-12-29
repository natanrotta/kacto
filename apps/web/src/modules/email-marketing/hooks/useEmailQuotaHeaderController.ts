import { useTranslation } from "react-i18next";

import { useEmailQuotaQuery } from "@/modules/email-marketing/application/queries/useEmailCampaigns";

export function useEmailQuotaHeaderController() {
  const { t } = useTranslation("emailMarketing");
  const { data: quota } = useEmailQuotaQuery();
  return { t, quota };
}
