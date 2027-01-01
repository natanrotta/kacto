import { useSectors } from "../application/queries/useSectors";
import { useRetryBlocked } from "@/shared/hooks/useRetryBlocked";
import { retryDeadline } from "@/core/errors/AppError";
import { useCallback, useEffect, useMemo, useState } from "react";

import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { INBOX_TABS } from "@kacto/shared-types";

import { useDevicesListQuery } from "@/modules/devices";

import { usePrefetchChatMessages } from "@/modules/conversations/application/queries/useChatMessages";
import {
  useInboxChatQuery,
  useInboxChatsInfiniteQuery,
} from "@/modules/conversations/application/queries/useInbox";
import { useInboxAssigneesQuery } from "@/modules/conversations/application/queries/useInboxAssignees";
import {
  useInboxFilterDraft,
  useInboxFilters,
} from "@/modules/conversations/hooks/useInboxFilters";
import { formatShortDate } from "@/shared/utils/date/date";
import type { Chat } from "@/modules/conversations/domain/entities/Conversation";

/** The waits on screen move on with the clock. */
const CLOCK_TICK_MS = 30_000;
export function useInboxPageController() {
  const { t } = useTranslation("conversations");
  const { t: tc } = useTranslation("common");
  const navigate = useNavigate();
  const devicesQuery = useDevicesListQuery();
  const wait = useRetryBlocked(retryDeadline(devicesQuery));
  const devices = useMemo(() => devicesQuery.data ?? [], [devicesQuery.data]);
  const deviceNames = useMemo(
    () => new Map(devices.map(({ id, name }) => [id, name])),
    [devices],
  );
  const knownDeviceIds = useMemo(
    () => (devicesQuery.data ? new Set(deviceNames.keys()) : null),
    [devicesQuery.data, deviceNames],
  );
  const filters = useInboxFilters(knownDeviceIds);
  const { filter, selectedChatId, openChat, closeChat } = filters;

  const {
    open: filtersOpen,
    changeOpen: setFiltersOpen,
    apply: applyFilters,
    filters: editing,
  } = useInboxFilterDraft(knownDeviceIds, filters);
  const owners = useInboxAssigneesQuery(filtersOpen, editing.filter.assignee);
  const ownerName = owners.name;
  const selected = editing.filter.sectorId;
  const sector = useSectors(
    "",
    !!selected && selected !== "none",
    false,
    selected,
  );
  const sectorName = !selected
    ? null
    : selected === "none"
      ? t("sector.none")
      : (sector.items[0]?.name ??
        (sector.query.isLoading
          ? t("common:searchSelect.loading")
          : t("sector.unavailable")));

  const hasDevices = devices.length > 0;
  const inbox = useInboxChatsInfiniteQuery(filter, hasDevices);
  const prefetch = usePrefetchChatMessages();
  const filterKey = JSON.stringify(filter);

  // The list has the open chat as it is now; a link may open one it lacks.
  const listedChat = inbox.chats.find(({ id }) => id === selectedChatId);
  const isListSettled = !inbox.isLoading && !inbox.isPlaceholderData;
  const linkedChat = useInboxChatQuery(
    selectedChatId,
    hasDevices && isListSettled && !listedChat,
  );
  const freshChat = listedChat ?? linkedChat.data ?? null;
  // While it is read by its id (it just left the list), the conversation stays
  // as it was last seen: it never closes and opens again under the cursor.
  const [lastSeen, setLastSeen] = useState<Chat | null>(null);
  if (freshChat && freshChat !== lastSeen) setLastSeen(freshChat);
  const openedChat =
    freshChat ?? (lastSeen?.id === selectedChatId ? lastSeen : null);
  // Always the device of the chat, never the one of the filter: a reply must go
  // out from the number the person wrote to. It closes if that device is gone.
  const openDevice = devices.find(({ id }) => id === openedChat?.deviceId);
  const openChatNow = openDevice ? openedChat : null;

  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setClock(Date.now()), CLOCK_TICK_MS);
    return () => clearInterval(id);
  }, []);
  const now = clock + inbox.clockOffset;

  const [toolsOpen, setToolsOpen] = useState(false);
  const showChat = useCallback(
    (id: string) => {
      setToolsOpen(false);
      openChat(id);
    },
    [openChat],
  );
  const handleOpen = useCallback((chat: Chat) => showChat(chat.id), [showChat]);
  const [isNewChatOpen, setNewChatOpen] = useState(false);

  // The list a filter brings starts at its top, with the keyboard on nothing:
  // a new key once its own chats arrive (the old ones stay meanwhile, dimmed).
  const [listKey, setListKey] = useState(filterKey);
  if (!inbox.isPlaceholderData && !inbox.isLoading && listKey !== filterKey) {
    setListKey(filterKey);
  }

  const tabs = useMemo(
    () =>
      INBOX_TABS.filter((value) => value !== "waiting").map((value) => ({
        value,
        label: t(`tabs.${value}`),
      })),
    [t],
  );
  const chosenDevices = devices.filter(({ id }) =>
    filter.deviceIds.includes(id),
  );
  const { period } = filters;
  const activeCount = [
    filter.assignee,
    filter.sectorId,
    filter.reply,
    filter.service,
    filter.window,
    filter.channel,
    period,
    chosenDevices.length,
  ].filter(Boolean).length;
  const labelOf = ({ period, days }: typeof filters) => {
    if (period !== "custom") return period ? t(`period.${period}`) : null;
    // The days as the attendant reads them, at their own midnight.
    const day = (value: string) => formatShortDate(`${value}T00:00:00`);
    if (days.from && days.to) {
      return t("period.range", { from: day(days.from), to: day(days.to) });
    }
    if (days.from) return t("period.since", { from: day(days.from) });
    if (days.to) return t("period.until", { to: day(days.to) });
    return t("period.custom");
  };
  const periodLabel = labelOf(filters);
  const filterDraft = {
    ...editing,
    apply: applyFilters,
    periodLabel: labelOf(editing),
  };

  return {
    t,
    tc,
    navigate,
    devicesQuery,
    wait,
    devices,
    deviceNames,
    filters,
    filter,
    closeChat,
    filtersOpen,
    filterDraft,
    setFiltersOpen,
    owners,
    ownerName,
    sectorName,
    hasDevices,
    inbox,
    prefetch,
    listedChat,
    linkedChat,
    openDevice,
    openChatNow,
    now,
    toolsOpen,
    setToolsOpen,
    showChat,
    handleOpen,
    isNewChatOpen,
    setNewChatOpen,
    listKey,
    tabs,
    chosenDevices,
    activeCount,
    periodLabel,
  };
}
