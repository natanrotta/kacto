import { useTranslation } from "react-i18next";
import { emailVariablesOf } from "@kacto/shared-types";
import type { EmailTemplate } from "@/modules/email-marketing/domain/entities/EmailMarketing";

import { useEmailAudiencePreviewQuery } from "@/modules/email-marketing/application/queries/useEmailCampaigns";
import { useEmailConnectionQuery } from "@/modules/email-marketing/application/queries/useEmailConnection";
import { useMyEmailData } from "@/modules/email-marketing/hooks/useMyEmailData";
import {
  selectedCount,
  toAudience,
  type NewCampaignState,
} from "@/modules/email-marketing/utils/newCampaign";
import {
  formatSchedule,
  toScheduledAt,
} from "@/shared/utils/date/scheduleInput";

export function useCampaignReviewStepController({
  state,
  template,
  onEdit,
}: {
  state: NewCampaignState;
  template: EmailTemplate | null;
  onEdit: (index: number) => void;
}) {
  const { t } = useTranslation("emailMarketing");
  const { data: connection } = useEmailConnectionQuery();
  const scheduledAt =
    state.when === "schedule" ? toScheduledAt(state.schedule) : null;
  const when = scheduledAt
    ? t("newCampaign.review.scheduled", formatSchedule(scheduledAt))
    : t("newCampaign.review.now");
  const count = selectedCount(state.selection);
  const me = useMyEmailData();
  const { data: audience } = useEmailAudiencePreviewQuery(
    { audience: toAudience(state), templateId: state.templateId },
    template !== null && emailVariablesOf(template).length > 0,
  );
  return { state, template, onEdit, t, connection, when, count, me, audience };
}
