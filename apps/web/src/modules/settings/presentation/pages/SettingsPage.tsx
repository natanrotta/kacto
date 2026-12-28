import { Suspense, type ReactNode, useCallback, useMemo } from "react";
import { Box, Flex, Skeleton } from "@chakra-ui/react";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { requestLeave } from "@/shared/hooks/useUnsavedChangesGuard";
import {
  matchPath,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  FiBriefcase,
  FiCode,
  FiFileText,
  FiListOrdered,
  FiSettings,
  FiSparkles,
  FiSmartphone,
  FiMessageCircle,
  FiUser,
  FiUsers,
  FiWebhook,
} from "@/shared/components/icons";
import { PageHeader } from "@/shared/components/ui/PageHeader";
import {
  PAGE_GUTTER_TOP,
  PAGE_GUTTER_TOP_BLEED,
  PAGE_GUTTER_X,
  PAGE_GUTTER_X_BLEED,
} from "@/shared/constants/layout";
import { ApiPage } from "@/modules/account/presentation/pages/ApiPage";
import { useAuth } from "@/modules/auth";
import { CustomFieldTemplatePage } from "@/modules/custom-fields/presentation/pages/CustomFieldTemplatePage";
import { TemplatesPanel, useCanManageTemplates } from "@/modules/custom-fields";
import { AccountPanel } from "../components/AccountPanel";
import { ApprovalsPanel } from "@/modules/settings/presentation/components/ApprovalsPanel";
import { PreferencesPanel } from "@/modules/settings/presentation/components/PreferencesPanel";
import { ProfilePanel } from "@/modules/settings/presentation/components/ProfilePanel";
import {
  SectionSidebar,
  type SectionSidebarItem,
} from "@/shared/components/ui/SectionSidebar";
import { KnowledgePanel } from "@/modules/knowledge";
import { TeamPanel } from "@/modules/team/presentation/TeamPanel";
import { AccountWebhooksPanel } from "@/modules/webhooks";

import {
  SETTINGS_SECTIONS,
  type SettingsSectionKey,
} from "@/shared/constants/settings";
import { SettingsHeader } from "@/shared/components/ui/SettingsHeader";

const ICONS = {
  api: FiCode,
  profile: FiUser,
  team: FiUsers,
  account: FiBriefcase,
  devices: FiSmartphone,
  templates: FiMessageCircle,
  preferences: FiSettings,
  "custom-fields": FiListOrdered,
  knowledge: FiFileText,
  approvals: FiSparkles,
  webhooks: FiWebhook,
} as const;

/**
 * The section is in the URL (`?tab=`), so a link can open one of them; an
 * old link to Segurança opens Perfil, where the password now is.
 */
export function SettingsPage({
  devices,
  templates,
}: {
  devices?: ReactNode;
  templates?: ReactNode;
}) {
  const { pathname } = useLocation();
  const { templateId } = useParams();
  const navigate = useNavigate();
  const { t } = useTranslation("settings");
  const { user } = useAuth();
  const [params] = useSearchParams();
  const requested = templateId
    ? "custom-fields"
    : matchPath(ROUTE_PATHS.devices, pathname)
      ? "devices"
      : matchPath(ROUTE_PATHS.templates, pathname)
        ? "templates"
        : params.get("tab");
  const canSeeDevices = user?.active?.features.includes("DEVICES");
  const canSeeTemplates = user?.active?.features.includes("TEMPLATES");
  const canManage = user?.active?.role === "ADMIN";
  const approvals =
    canManage && !!user?.active?.features.includes("AI_ACTIONS");
  const api = user?.active?.features.includes("PUBLIC_API");
  const webhooks =
    canManage && !!user?.active?.features.includes("DEVICE_WEBHOOKS");
  const customFields = useCanManageTemplates();

  const items = useMemo<SectionSidebarItem<SettingsSectionKey>[]>(
    () =>
      SETTINGS_SECTIONS.filter(
        (value) =>
          (value !== "account" || canManage) &&
          (value !== "team" || canManage) &&
          (value !== "devices" || canSeeDevices) &&
          (value !== "templates" || canSeeTemplates) &&
          (value !== "approvals" || approvals) &&
          (value !== "custom-fields" || customFields) &&
          (value !== "api" || api) &&
          (value !== "webhooks" || webhooks),
      ).map((value) => ({
        value,
        icon: ICONS[value],
        label: t(`page.nav.${value}.label`),
        hint: t(`page.nav.${value}.hint`),
      })),
    [
      t,
      canManage,
      approvals,
      customFields,
      api,
      webhooks,
      canSeeDevices,
      canSeeTemplates,
    ],
  );
  const section =
    items.find(({ value }) => value === requested)?.value ?? "profile";

  const handleSection = useCallback(
    (value: SettingsSectionKey) => {
      if (!templateId && section === value) return;
      requestLeave(() =>
        navigate(
          {
            pathname: ROUTE_PATHS.settings,
            search: value === "profile" ? "" : "?tab=" + value,
          },
          { replace: true },
        ),
      );
    },
    [navigate, templateId, section],
  );

  // The shell renders a page only with a session.
  if (!user) return null;
  const modulePanel = section === "devices" || section === "templates";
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
          heading={t("page.nav.group")}
          dataCy="settings"
          items={items}
          value={section}
          onChange={handleSection}
        />
        <Box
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
            <CustomFieldTemplatePage />
          ) : modulePanel ? (
            <Suspense
              key={section + user.active?.id}
              fallback={
                <>
                  <SettingsHeader section={section} />
                  <Skeleton h="360px" />
                </>
              }
            >
              {section === "devices" ? devices : templates}
            </Suspense>
          ) : section === "api" ? (
            <ApiPage key={user.active?.id} />
          ) : section === "account" && user.active ? (
            <AccountPanel key={user.active.id} account={user.active.id} />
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
