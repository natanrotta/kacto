import { useState } from "react";

import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import {
  FiFileText,
  FiMessageCircle,
  FiSmartphone,
} from "@/design-system/foundations/icons";

import { useHomeQuery } from "@/modules/home/application/queries/useHome";
import { useHomeFilters } from "@/modules/home/hooks/useHomeFilters";

export function useHomePageController() {
  const { t, i18n } = useTranslation("home");
  const navigate = useNavigate();
  const [editing, edit] = useState(false);
  const { range, setRange, filters, reset, apply } = useHomeFilters();
  const {
    account,
    overview,
    unread,
    pending,
    error,
    refresh,
    waitingForCounts,
  } = useHomeQuery(filters);
  const { data, isFetching } = overview;
  const {
    contacts,
    email,
    campaigns,
    pipeline,
    devices,
    approvedTemplates,
    messages,
    ai,
  } = data ?? {};
  const days = filters.from ? (data?.days.length ?? 0) : Number(range);
  const rows = [
    {
      icon: FiMessageCircle,
      label: t("unread"),
      value: unread,
      to: ROUTE_PATHS.inbox,
    },
    {
      icon: FiSmartphone,
      label: t("connected"),
      value:
        devices &&
        t("ratio", { active: devices.connected, total: devices.total }),
      to: ROUTE_PATHS.devices,
    },
    {
      icon: FiFileText,
      label: t("approved"),
      value: approvedTemplates,
      to: ROUTE_PATHS.templates,
    },
  ].filter((row) => row.value !== undefined);
  const hasPeriod = !!(
    contacts ||
    pipeline ||
    email ||
    messages ||
    ai?.agents.length
  );
  const hasContent = hasPeriod || !!(rows.length || ai || campaigns);
  const hasFilters = Object.keys(filters).length > 0;
  return {
    t,
    i18n,
    navigate,
    editing,
    edit,
    range,
    setRange,
    filters,
    reset,
    apply,
    account,
    overview,
    pending,
    error,
    refresh,
    waitingForCounts,
    data,
    isFetching,
    email,
    campaigns,
    pipeline,
    messages,
    ai,
    days,
    rows,
    hasPeriod,
    hasContent,
    hasFilters,
  };
}
