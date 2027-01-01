import { DelayedSkeleton } from "@/design-system/feedback/DelayedSkeleton";
import { Panel } from "@/design-system/layout/Panel";
import type { SettingsSectionKey } from "@/shared/constants/settings";
import { DetailPageSkeleton } from "@/design-system/feedback/DetailPageSkeleton";
import { TableSkeleton } from "@/design-system/feedback/TableSkeleton";
import {
  useFallbackPhase,
  useEnterOnChange,
  MOTION,
} from "@/design-system/motion";
import { Suspense, useRef, type ReactNode } from "react";
import {
  SectorsPanel,
  QuickTextsPanel,
  AccountScheduledPanel,
} from "@/modules/conversations/routes";
import { Box, Flex } from "@chakra-ui/react";

import { FiSettings } from "@/design-system/foundations/icons";
import { PageHeader } from "@/design-system/layout/PageHeader";
import {
  PAGE_GUTTER_TOP,
  PAGE_GUTTER_TOP_BLEED,
  PAGE_GUTTER_X,
  PAGE_GUTTER_X_BLEED,
} from "@/shared/constants/layout";
import { CalendarSettings } from "@/modules/calendar/routes";
import { ApiPage } from "@/modules/account/routes";

import { CustomFieldTemplatePage } from "@/modules/custom-fields/routes";
import { TemplatesPanel } from "@/modules/custom-fields";
import { ApprovalsPanel } from "@/modules/settings/components/ApprovalsPanel";
import { PreferencesPanel } from "@/modules/settings/components/PreferencesPanel";
import { ProfilePanel } from "@/modules/settings/components/ProfilePanel";
import { SectionSidebar } from "@/design-system/navigation/SectionSidebar";
import { KnowledgePanel } from "@/modules/knowledge";
import { TeamPanel } from "@/modules/team";
import { AccountWebhooksPanel } from "@/modules/webhooks";

import { SettingsHeader } from "@/design-system/layout/SettingsHeader";
import { useSettingsPageController } from "@/modules/settings/hooks/useSettingsPageController";

import { lazyWithRetry } from "@/app/router/lazyWithRetry";
const TrashPanel = lazyWithRetry(() =>
  import("../components/TrashPanel").then((m) => ({ default: m.TrashPanel })),
);
function LoadingPanel({ section }: { section: SettingsSectionKey }) {
  const phase = useFallbackPhase(section);
  if (section === "custom-fields") {
    return (
      <DelayedSkeleton phase={phase}>
        <DetailPageSkeleton variant="two-column" />
      </DelayedSkeleton>
    );
  }
  return (
    <>
      <SettingsHeader section={section} />
      <Panel>
        <TableSkeleton phase={phase} />
      </Panel>
    </>
  );
}

/**
 * The section is in the URL (`?tab=`), so a link can open one of them; an
 * old link to Segurança opens Perfil, where the password now is.
 */
export function SettingsPage(props: {
  devices?: ReactNode;
  templates?: ReactNode;
}) {
  const {
    devices,
    templates,
    templateId,
    t,
    user,
    canManage,
    items,
    grouping,
    section,
    handleSection,
  } = useSettingsPageController(props);

  const panel = useRef<HTMLDivElement>(null);
  useEnterOnChange(panel, section, {
    y: 4,
    opacity: 0.6,
    durationMs: MOTION.base,
  });

  // The shell renders a page only with a session.
  if (!user) return null;
  const loadingPanel = <LoadingPanel section={section} />;
  const modulePanel =
    section === "sectors" ||
    section === "quick-texts" ||
    section === "calendar" ||
    section === "scheduled-messages" ||
    section === "devices" ||
    section === "templates";
  return (
    <>
      <PageHeader
        icon={FiSettings}
        title={t("page.title")}
        description={t("page.description", { name: user.name })}
      />
      <Flex
        direction={{ base: "column", lg: "row" }}
        flexGrow={1}
        mx={PAGE_GUTTER_X_BLEED}
        mt={PAGE_GUTTER_TOP_BLEED}
        mb={PAGE_GUTTER_TOP_BLEED}
        minH={0}
      >
        <SectionSidebar
          label={t("page.nav.label")}
          heading={t("page.nav.heading")}
          grouping={grouping}
          dataCy="settings"
          items={items}
          value={section}
          onChange={handleSection}
        />
        <Box
          ref={panel}
          as="section"
          aria-labelledby="settings-section-title"
          flex="1"
          minW={0}
          px={PAGE_GUTTER_X}
          py={PAGE_GUTTER_TOP}
        >
          {(section === "profile" || section === "preferences") && (
            <SettingsHeader section={section} />
          )}
          {templateId ? (
            <Suspense fallback={loadingPanel}>
              <CustomFieldTemplatePage />
            </Suspense>
          ) : modulePanel ? (
            <Suspense key={section + user.active?.id} fallback={loadingPanel}>
              {section === "sectors" ? (
                <SectorsPanel />
              ) : section === "quick-texts" ? (
                <QuickTextsPanel />
              ) : section === "calendar" ? (
                <CalendarSettings />
              ) : section === "scheduled-messages" ? (
                <AccountScheduledPanel />
              ) : section === "devices" ? (
                devices
              ) : (
                templates
              )}
            </Suspense>
          ) : section === "trash" && user.active && canManage ? (
            <Suspense fallback={loadingPanel}>
              <TrashPanel
                openTeam={() => handleSection("team")}
                key={user.active.id + user.id + user.active.features.join()}
                scope={user.active.id + user.id + user.active.features.join()}
                features={user.active.features}
              />
            </Suspense>
          ) : section === "api" || section === "mcp" ? (
            <Suspense fallback={loadingPanel}>
              <ApiPage key={section + user.active?.id} section={section} />
            </Suspense>
          ) : section === "knowledge" && user.active ? (
            <KnowledgePanel
              key={user.active.id}
              account={user.active.id}
              canManage={canManage}
            />
          ) : section === "webhooks" ? (
            <AccountWebhooksPanel
              key={user.active?.id}
              account={user.active?.id ?? ""}
            />
          ) : section === "team" && user.active ? (
            <TeamPanel key={user.active.id} account={user.active} />
          ) : section === "profile" ? (
            <ProfilePanel user={user} />
          ) : section === "preferences" ? (
            <PreferencesPanel />
          ) : section === "custom-fields" ? (
            <TemplatesPanel />
          ) : (
            <ApprovalsPanel />
          )}
        </Box>
      </Flex>
    </>
  );
}
