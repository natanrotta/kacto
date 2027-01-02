import { useEffect, useRef, useState } from "react";

import { useTranslation } from "react-i18next";
import { type DeviceType } from "@kacto/shared-types";

import { type useInboxFilters } from "@/modules/conversations/hooks/useInboxFilters";
import type { useInboxAssigneesQuery } from "@/modules/conversations/application/queries/useInboxAssignees";

export type Section = "sector" | "assignee" | "period" | "channel" | "device";

export interface InboxFilterMenuProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApply: () => void;
  filters: ReturnType<typeof useInboxFilters>;
  activeCount: number;
  periodLabel: string | null;
  sectorName: string | null;
  owners: ReturnType<typeof useInboxAssigneesQuery>;
  devices: readonly { id: string; name: string; type: DeviceType }[];
}
export function useInboxFilterMenuController({
  open,
  onOpenChange,
  filters,
  activeCount,
  owners,
  sectorName,
  periodLabel,
  devices,
}: InboxFilterMenuProps) {
  const { t } = useTranslation("conversations");
  const { t: tc } = useTranslation("common");
  const [section, setSection] = useState<Section | null>(null);
  const {
    filter,
    days,
    period,
    setReply,
    setService,
    setWindow,
    setAssignee,
    setPeriod,
  } = filters;
  const { reply, service, window, channel, deviceIds } = filter;
  const body = useRef<HTMLDivElement>(null);
  // Replacing the section removes the focused control. Keep keyboard
  // navigation in the panel and return to the row that opened the section.
  const previous = useRef<Section | null>(null);
  useEffect(() => {
    if (open && section !== previous.current) {
      const selector = section
        ? "button"
        : `[data-section="${previous.current}"]`;
      body.current?.querySelector<HTMLButtonElement>(selector)?.focus();
    }
    previous.current = section;
  }, [open, section]);
  const labels = {
    sector: t("sector.label"),
    assignee: tc("assignee.label"),
    period: t("filters.period"),
    channel: t("filters.channel"),
    device: t("filters.device"),
  };
  const changeOpen = (next: boolean) => {
    if (!next) setSection(null);
    onOpenChange(next);
  };
  const back = () => setSection(null);
  return {
    open,
    filters,
    activeCount,
    owners,
    periodLabel,
    devices,
    t,
    tc,
    section,
    setSection,
    days,
    period,
    setReply,
    setService,
    setWindow,
    setAssignee,
    setPeriod,
    reply,
    service,
    window,
    channel,
    deviceIds,
    body,
    sectorName,
    labels,
    changeOpen,
    back,
  };
}
