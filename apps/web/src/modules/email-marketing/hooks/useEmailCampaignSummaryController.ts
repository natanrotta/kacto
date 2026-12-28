import { useTranslation } from "react-i18next";

import type { EmailCampaignDetail } from "@/modules/email-marketing/domain/entities/EmailMarketing";

import { useEmailQuotaQuery } from "@/modules/email-marketing/application/queries/useEmailCampaigns";
import { useEmailTemplateQuery } from "@/modules/email-marketing/application/queries/useEmailTemplates";
import { campaignSubtitle } from "@/modules/email-marketing/utils/campaignDisplay";
import { problemsOf } from "@/modules/email-marketing/utils/campaignMetrics";

export interface EmailCampaignSummaryProps {
  campaign: EmailCampaignDetail;
  onOpenTemplate: (templateId: string) => void;
}
export function useEmailCampaignSummaryController({
  campaign,
  onOpenTemplate,
}: EmailCampaignSummaryProps) {
  const { t } = useTranslation("emailMarketing");
  const { data: quota } = useEmailQuotaQuery();
  // A draft sends its template as it is on the day; the others have a copy.
  const { data: template } = useEmailTemplateQuery(
    campaign.status === "DRAFT" && !campaign.templateDeleted
      ? campaign.templateId
      : undefined,
  );
  const { metrics } = campaign;
  const { rates } = metrics;
  const problems = problemsOf(metrics);
  const subtitle = campaignSubtitle(campaign, quota);
  const notes = [
    subtitle ? t(subtitle.key, subtitle.values) : null,
    campaign.estimatedDays && campaign.status !== "DRAFT"
      ? t("detail.endsIn", { count: campaign.estimatedDays })
      : null,
    campaign.sharingWith > 0 && campaign.status === "SENDING"
      ? t("detail.sharing", { count: campaign.sharingWith })
      : null,
  ].filter((note): note is string => note !== null);
  return {
    campaign,
    onOpenTemplate,
    t,
    template,
    metrics,
    rates,
    problems,
    notes,
  };
}
