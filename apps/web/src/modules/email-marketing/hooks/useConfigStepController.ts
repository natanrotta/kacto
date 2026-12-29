import { useMemo } from "react";

import { useTranslation } from "react-i18next";
import type { EmailTemplate } from "@/modules/email-marketing/domain/entities/EmailMarketing";

import { useEmailConnectionQuery } from "@/modules/email-marketing/application/queries/useEmailConnection";
import {
  quickSchedules,
  type NewCampaignState,
} from "@/modules/email-marketing/utils/newCampaign";

export function useConfigStepController({
  state,
  template,
  templatesPending,
  onChange,
  errors,
}: {
  state: NewCampaignState;
  template: EmailTemplate | null;
  templatesPending: boolean;
  onChange: (next: Partial<NewCampaignState>) => void;
  errors: {
    name?: string;
    template?: string;
    fromName?: string;
    replyTo?: string;
    schedule?: string;
  };
}) {
  const { t } = useTranslation("emailMarketing");
  const { data: connection } = useEmailConnectionQuery();
  const picks = useMemo(() => quickSchedules(), []);
  return {
    state,
    template,
    templatesPending,
    onChange,
    errors,
    t,
    connection,
    picks,
  };
}
