import { useState } from "react";
import { FiEdit2 } from "@/shared/components/icons";
import { StatusBadge } from "@/shared/components/ui/StatusBadge";
import { SettingsHeader } from "@/shared/components/ui/SettingsHeader";
import { DeviceTypeIcon } from "@/shared/components/ui/DeviceTypeIcon";
import { RetryNotice } from "@/shared/components/ui/RetryNotice";
import { Box, Button, Skeleton, Stack } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { Panel } from "@/shared/components/ui/Panel";
import { useAiNoticeSettings } from "@/modules/ai-actions";
import { NoticeMessageModal } from "@/modules/settings/presentation/components/NoticeMessageModal";
import { NoticePhoneSection } from "@/modules/settings/presentation/components/NoticePhoneSection";
import { NoticeTogglesSection } from "@/modules/settings/presentation/components/NoticeTogglesSection";
import { NotifierSection } from "@/modules/settings/presentation/components/NotifierSection";

const SKELETON_SECTIONS = [0, 1, 2] as const;

/**
 * Aprovações: the agents' requests on WhatsApp. The number that sends them,
 * the user's number that answers, what is worth a notice, and the approval
 * message. The agents themselves are in Ações da IA.
 */
export function ApprovalsPanel() {
  const { t } = useTranslation("settings");
  const query = useAiNoticeSettings();
  const settings = query.data;

  const [editing, setEditing] = useState(false);
  const connected = settings?.notifier?.status === "CONNECTED";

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
        {settings ? (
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
        ) : (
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
        )}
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
