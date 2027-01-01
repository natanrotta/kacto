import { useLoadingPhase } from "@/design-system/motion";
import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { Box, Button } from "@chakra-ui/react";

import {
  FiCalendar,
  FiPause,
  FiPlay,
  FiSend,
  FiX,
} from "@/design-system/foundations/icons";
import { SectionCardSkeleton } from "@/design-system/feedback/SectionCardSkeleton";
import { AppModal } from "@/design-system/overlays/AppModal";
import { ConfirmDialog } from "@/design-system/overlays/ConfirmDialog";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { PageTabs } from "@/design-system/navigation/PageTabs";
import { StatusBadge } from "@/design-system/data/StatusBadge";

import { EmailCampaignSummary } from "@/modules/email-marketing/components/EmailCampaignSummary";
import { EmailRecipientsTable } from "@/modules/email-marketing/components/EmailRecipientsTable";
import { ScheduleDialog } from "@/modules/email-marketing/components/ScheduleDialog";

import { CAMPAIGN_TONES } from "@/modules/email-marketing/utils/campaignDisplay";
import { useEmailCampaignModalController } from "@/modules/email-marketing/hooks/useEmailCampaignModalController";
import type { Tab } from "@/modules/email-marketing/hooks/useEmailCampaignModalController";
import type { EmailCampaignModalProps } from "@/modules/email-marketing/hooks/useEmailCampaignModalController";

const ICONS = {
  start: FiSend,
  schedule: FiCalendar,
  unschedule: FiX,
  pause: FiPause,
  resume: FiPlay,
  cancel: null,
  trash: null,
} as const;

/** A campaign in a modal: its state and actions in the header, Resumo (the
 *  numbers, the problems, the content) and Contatos (who got it). */
export function EmailCampaignModal(props: EmailCampaignModalProps) {
  const {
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
  } = useEmailCampaignModalController(props);
  const phase = useLoadingPhase(!!shownId && isPending);

  const retiring = actions.includes("trash");
  return (
    <AppModal
      isOpen={campaignId !== null}
      onClose={onClose}
      title={campaign?.name ?? t("detail.title")}
      titleAfter={
        campaign ? (
          <StatusBadge
            status={CAMPAIGN_TONES[campaign.status]}
            label={t(`campaigns.status.${campaign.status}`)}
            isPending={campaign.status === "SENDING"}
          />
        ) : null
      }
      headerActions={
        phase === "ready" && actions.length > 0
          ? actions.map((action) => {
              const Icon = ICONS[action];
              const isCancel = action === "cancel" || action === "trash";
              return (
                <Button
                  key={action}
                  size="sm"
                  variant={isCancel ? "ghost" : "outline"}
                  colorPalette={isCancel ? "red" : undefined}
                  loading={
                    command.isPending && command.variables?.command === action
                  }
                  disabled={command.isPending}
                  onClick={() =>
                    action === "schedule"
                      ? setIsScheduling(true)
                      : isCancel
                        ? setIsCanceling(true)
                        : run(action)
                  }
                  data-cy={`email-campaign-${action}`}
                >
                  {Icon ? <Icon /> : null}
                  {labelOf(action)}
                </Button>
              );
            })
          : undefined
      }
      size="xl"
      scrollBehavior="inside"
      isBodyFlush
      isBodyFill
      isTabbed
      hideFooter
    >
      {phase !== "ready" ? (
        <DelayedSkeleton phase={phase}>
          <Box p="6">
            <SectionCardSkeleton lines={6} />
          </Box>
        </DelayedSkeleton>
      ) : isError || !campaign ? (
        <EmptyState
          title={t("detail.notFound")}
          description={t("templates.loadErrorDescription")}
          size="sm"
        />
      ) : (
        <PageTabs
          items={[
            { value: "summary", label: t("detail.tabs.summary") },
            { value: "recipients", label: t("detail.tabs.recipients") },
          ]}
          value={tab}
          onChange={(value) => setTab(value as Tab)}
          ariaLabel={t("detail.tabs.label")}
          isFill
        >
          {tab === "summary" ? (
            <Box flex="1" minH="0" overflowY="auto">
              <EmailCampaignSummary
                campaign={campaign}
                onOpenTemplate={onOpenTemplate}
              />
            </Box>
          ) : (
            <EmailRecipientsTable campaign={campaign} />
          )}
        </PageTabs>
      )}

      {isScheduling && campaign ? (
        <ScheduleDialog
          isOpen
          onClose={() => setIsScheduling(false)}
          current={campaign.scheduledAt}
          isSaving={schedule.isPending}
          onSchedule={(scheduledAt) =>
            schedule.mutate(
              { id: campaign.id, scheduledAt },
              {
                onSuccess: () => {
                  setIsScheduling(false);
                  showSuccess(t("detail.done.schedule"));
                },
              },
            )
          }
        />
      ) : null}
      <ConfirmDialog
        isOpen={isCanceling}
        onClose={() => setIsCanceling(false)}
        onConfirm={() => run(retiring ? "trash" : "cancel")}
        title={t(retiring ? "detail.trashTitle" : "detail.cancelTitle")}
        description={t(
          retiring ? "detail.trashDescription" : "detail.cancelDescription",
        )}
        confirmLabel={labelOf(retiring ? "trash" : "cancel")}
        isLoading={command.isPending}
        isDanger
      />
    </AppModal>
  );
}
