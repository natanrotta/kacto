import { useTranslation } from "react-i18next";

import { useEmailQuotaQuery } from "@/modules/email-marketing/application/queries/useEmailCampaigns";

export function useQuotaTodayController() {
  const { t } = useTranslation("emailMarketing");
  const { data: quota } = useEmailQuotaQuery();
  const sent = quota?.sentToday ?? 0;
  const limit = quota?.dailyLimit ?? 0;
  return { t, quota, sent, limit };
}
