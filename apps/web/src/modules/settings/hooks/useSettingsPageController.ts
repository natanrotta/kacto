import { type ReactNode, useCallback, useMemo } from "react";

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
  FiCode,
  FiTrash2,
  FiClock,
  FiLayers,
  FiList,
  FiFileText,
  FiListOrdered,
  FiSettings,
  FiSparkles,
  FiSmartphone,
  FiMessageCircle,
  FiUser,
  FiUsers,
  FiWebhook,
} from "@/design-system/foundations/icons";

import { TRASH_ENTITIES, TRASH_FEATURE } from "@kacto/shared-types";
import { useAuth } from "@/modules/auth";

import { useCanManageTemplates } from "@/modules/custom-fields";

import { type SectionSidebarItem } from "@/design-system/navigation/SectionSidebar";

import {
  SETTINGS_SECTIONS,
  type SettingsSectionKey,
} from "@/shared/constants/settings";

const ICONS = {
  api: FiCode,
  trash: FiTrash2,
  sectors: FiLayers,
  "quick-texts": FiList,
  "scheduled-messages": FiClock,
  profile: FiUser,
  team: FiUsers,
  devices: FiSmartphone,
  templates: FiMessageCircle,
  preferences: FiSettings,
  "custom-fields": FiListOrdered,
  knowledge: FiFileText,
  approvals: FiSparkles,
  webhooks: FiWebhook,
} as const;
export function useSettingsPageController({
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
  const inbox = user?.active?.features.includes("INBOX");
  const scheduled =
    inbox && user?.active?.features.includes("SCHEDULED_MESSAGES");
  const canSeeDevices = user?.active?.features.includes("DEVICES");
  const canSeeTemplates = user?.active?.features.includes("TEMPLATES");
  const canManage = user?.active?.role === "ADMIN";
  const trash =
    canManage &&
    TRASH_ENTITIES.some((kind) =>
      user?.active?.features.includes(TRASH_FEATURE[kind]),
    );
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
          (value !== "sectors" || (inbox && canManage)) &&
          (value !== "quick-texts" || inbox) &&
          (value !== "scheduled-messages" || scheduled) &&
          (value !== "team" || canManage) &&
          (value !== "trash" || trash) &&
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
      trash,
      approvals,
      customFields,
      api,
      webhooks,
      inbox,
      scheduled,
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
  return {
    devices,
    templates,
    templateId,
    t,
    user,
    canManage,
    items,
    section,
    handleSection,
  };
}
