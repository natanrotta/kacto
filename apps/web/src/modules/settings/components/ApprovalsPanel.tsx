import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { useLoadingPhase } from "@/design-system/motion";
import { FiEdit2 } from "@/design-system/foundations/icons";
import { StatusBadge } from "@/design-system/data/StatusBadge";
import { SettingsHeader } from "@/design-system/layout/SettingsHeader";
import { DeviceTypeIcon } from "@/entities/channels/DeviceTypeIcon";
import { RetryNotice } from "@/design-system/feedback/RetryNotice";
import { Box, Button, Skeleton, Stack } from "@chakra-ui/react";

import { Panel } from "@/design-system/layout/Panel";

import { NoticeMessageModal } from "@/modules/settings/components/NoticeMessageModal";
import { NoticePhoneSection } from "@/modules/settings/components/NoticePhoneSection";
import { NoticeTogglesSection } from "@/modules/settings/components/NoticeTogglesSection";
import { NotifierSection } from "@/modules/settings/components/NotifierSection";
import { useApprovalsPanelController } from "@/modules/settings/hooks/useApprovalsPanelController";

const SKELETON_SECTIONS = [0, 1, 2] as const;

/**
 * Aprovações: the agents' requests on WhatsApp. The number that sends them,
 * the user's number that answers, what is worth a notice, and the approval
 * message. The agents themselves are in Ações da IA.
 */
export function ApprovalsPanel() {
  const { t, query, settings, editing, setEditing, connected } =
    useApprovalsPanelController();
  const phase = useLoadingPhase(query.isPending, "approvals");

  return (
    <>
      <SettingsHeader section="approvals">
        <Button
          size="sm"
          variant="outline"
          disabled={!settings}
          onClick={() => setEditing(true)}
        >
          <FiEdit2 />
          {t("approvals.edit")}
        </Button>
      </SettingsHeader>
      <Panel
        title={t("approvals.channel")}
        icon={<DeviceTypeIcon type="WHATSAPP" boxSize={6} />}
        actions={
          settings && (
            <StatusBadge
              status={
                connected ? (settings.phone ? "success" : "info") : "neutral"
              }
              label={t(
                !connected
                  ? "approvals.panelOnly"
                  : settings.phone
                    ? "approvals.ready"
                    : "approvals.pending",
              )}
            />
          )
        }
      >
        {phase !== "ready" ? (
          <DelayedSkeleton phase={phase}>
            <Stack gap="0" aria-hidden data-cy="approvals-skeleton">
              {SKELETON_SECTIONS.map((section) => (
                <Stack
                  key={section}
                  gap="3"
                  px="5"
                  py="5"
                  borderTopWidth={section === 0 ? 0 : "1px"}
                  borderColor="border.subtle"
                >
                  <Skeleton h="4" w="30%" />
                  <Skeleton h="3" w="55%" />
                  <Skeleton h="14" borderRadius="xl" />
                </Stack>
              ))}
            </Stack>
          </DelayedSkeleton>
        ) : settings ? (
          <>
            <NotifierSection notifier={settings.notifier} />
            <NoticePhoneSection settings={settings} />
            <NoticeTogglesSection settings={settings} />
          </>
        ) : query.isError ? (
          <Box p="5">
            <RetryNotice
              title={t("approvals.loadError.title")}
              description={t("approvals.loadError.description")}
              retryLabel={t("approvals.loadError.retry")}
              onRetry={() => void query.refetch()}
            />
          </Box>
        ) : null}
      </Panel>
      {settings && editing && (
        <NoticeMessageModal
          settings={settings}
          onClose={() => setEditing(false)}
        />
      )}
    </>
  );
}
