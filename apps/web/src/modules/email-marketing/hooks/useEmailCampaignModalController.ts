import { useAuth } from "@/modules/auth";
import { useState } from "react";

import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";
import type { EmailCampaignCommand } from "@/modules/email-marketing/domain/repositories/EmailCampaignRepository";
import type { EmailCampaignDetail } from "@/modules/email-marketing/domain/entities/EmailMarketing";

import { useEmailCampaignQuery } from "@/modules/email-marketing/application/queries/useEmailCampaigns";
import {
  useEmailCampaignCommandMutation,
  useScheduleEmailCampaignMutation,
} from "@/modules/email-marketing/application/mutations/useEmailCampaignsMutations";

type Action = EmailCampaignCommand | "schedule";

/** What each status can do, in the order of the header. */
const ACTIONS: Record<EmailCampaignDetail["status"], Action[]> = {
  DRAFT: ["start", "schedule", "cancel"],
  SCHEDULED: ["start", "schedule", "unschedule"],
  SENDING: ["pause", "cancel"],
  PAUSED: ["resume", "cancel"],
  COMPLETED: ["trash"],
  CANCELED: ["trash"],
};

export type Tab = "summary" | "recipients";

export interface EmailCampaignModalProps {
  /** The campaign shown; `null` closes it. */
  campaignId: string | null;
  onClose: () => void;
  /** "Ver template". */
  onOpenTemplate: (templateId: string) => void;
}
export function useEmailCampaignModalController({
  campaignId,
  onClose,
  onOpenTemplate,
}: EmailCampaignModalProps) {
  const { t } = useTranslation("emailMarketing");
  const { showSuccess } = useNotify();
  const [tab, setTab] = useState<Tab>("summary");
  // The campaign stays on screen while the modal closes (its exit
  // animation); another one opens on its summary.
  const [shownId, setShownId] = useState(campaignId);
  if (campaignId !== null && campaignId !== shownId) {
    setShownId(campaignId);
    setTab("summary");
  }
  const { data: campaign, isPending, isError } = useEmailCampaignQuery(shownId);
  const command = useEmailCampaignCommandMutation();
  const schedule = useScheduleEmailCampaignMutation();
  const [isScheduling, setIsScheduling] = useState(false);
  const [isCanceling, setIsCanceling] = useState(false);

  const run = (action: EmailCampaignCommand) => {
    if (!campaign) return;
    command.mutate(
      { id: campaign.id, command: action },
      {
        onSuccess: () => {
          setIsCanceling(false);
          if (action === "trash") onClose();
          showSuccess(t(`detail.done.${action}`));
        },
      },
    );
  };

  const labelOf = (action: Action) =>
    action === "start" && campaign?.status === "SCHEDULED"
      ? t("detail.actions.sendNow")
      : action === "schedule" && campaign?.status === "SCHEDULED"
        ? t("detail.reschedule")
        : action === "cancel" && campaign?.status === "DRAFT"
          ? t("detail.actions.discard")
          : t(`detail.actions.${action}`);

  const active = useAuth().user?.active;
  const actions =
    campaign && active?.role === "ADMIN"
      ? ACTIONS[campaign.status].filter(
          (action) =>
            active.features.includes("CONTACTS") ||
            !["start", "schedule", "resume"].includes(action),
        )
      : [];
  return {
    campaignId,
    onClose,
    onOpenTemplate,
    t,
    showSuccess,
    tab,
    setTab,
    shownId,
    campaign,
    isPending,
    isError,
    command,
    schedule,
    isScheduling,
    setIsScheduling,
    isCanceling,
    setIsCanceling,
    run,
    labelOf,
    actions,
  };
}
