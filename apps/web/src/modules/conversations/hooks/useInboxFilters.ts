import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  INBOX_ASSIGNEE_TYPES,
  INBOX_TABS,
  type DeviceType,
  type InboxAssigneeFilter,
  type InboxWindow,
  type InboxReply,
} from "@kacto/shared-types";
import { useDebounce } from "@/shared/hooks/useDebounce";
import type {
  InboxFilter,
  InboxTab,
} from "@/modules/conversations/domain/entities/Conversation";
import {
  type InboxPeriod,
  isInboxPeriod,
  rangeOf,
} from "@/modules/conversations/utils/inboxPeriod";
import { dayOf, parseDay } from "@/shared/utils/date/dayRange";

const DEVICE_PARAM = "device";
const CHAT_PARAM = "chat";
const TAB_PARAM = "tab";
const REPLY_PARAM = "reply";
const SERVICE_PARAM = "service";
const WINDOW_PARAM = "window";
const SECTOR_PARAM = "sector";
const ASSIGNEE_PARAM = "assignee";
const PERIOD_PARAM = "period";
const FROM_PARAM = "from";
const TO_PARAM = "to";
const FILTER_KEYS = [
  DEVICE_PARAM,
  ASSIGNEE_PARAM,
  SECTOR_PARAM,
  REPLY_PARAM,
  WINDOW_PARAM,
  SERVICE_PARAM,
  TAB_PARAM,
  PERIOD_PARAM,
  FROM_PARAM,
  TO_PARAM,
];
const SEARCH_DEBOUNCE_MS = 300;

export function assigneeKey(owner?: InboxAssigneeFilter) {
  if (typeof owner !== "object") return owner;
  return "userId" in owner ? `user:${owner.userId}` : `agent:${owner.agentId}`;
}

function parseAssignee(value: string | null): InboxAssigneeFilter | undefined {
  if (value === "none") return value;
  const group = INBOX_ASSIGNEE_TYPES.find((type) => type === value);
  if (group) return group;
  const match =
    /^(user|agent):([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.exec(
      value ?? "",
    );
  if (!match?.[2]) return undefined;
  return match[1]?.toLowerCase() === "user"
    ? { userId: match[2] }
    : { agentId: match[2] };
}

const isInboxTab = (value: string | null): value is InboxTab =>
  (INBOX_TABS as readonly (string | null)[]).includes(value);

/**
 * What the inbox shows and what is open. The tab, the period (`?period=today`,
 * or `custom` with `from`/`to` days), the devices and the open chat sit in the
 * URL (`?tab=…&device=…&chat=…`): the device page links to its conversations,
 * and a list or a chat can be linked to. Never a search: it is what somebody
 * typed, so it never goes to a URL.
 *
 * @param knownDeviceIds the devices of the account, once known: a device in
 *   the URL that is gone does not filter.
 */
export function useInboxFilters(knownDeviceIds: ReadonlySet<string> | null) {
  const [params, setParams] = useSearchParams();
  return useFilterState(knownDeviceIds, params, setParams);
}

/** Keep the URL, the chat list and the selected chat untouched while editing. */
export function useInboxFilterDraft(
  knownDeviceIds: ReadonlySet<string> | null,
  live: ReturnType<typeof useInboxFilters>,
) {
  const [location, commit] = useSearchParams();
  const [params, setParams] = useState(location);
  const [open, setOpen] = useState(false);
  const draft = useFilterState(knownDeviceIds, params, setParams);
  function changeOpen(next: boolean) {
    if (next) {
      setParams(location);
      draft.setSearch(live.search);
      draft.setChannel(live.filter.channel);
    }
    setOpen(next);
  }
  function apply() {
    live.setSearch(draft.search);
    live.setChannel(draft.filter.channel);
    commit(
      (current) => {
        const next = new URLSearchParams(current);
        for (const key of FILTER_KEYS) {
          next.delete(key);
          for (const value of params.getAll(key)) next.append(key, value);
        }
        return next;
      },
      { replace: true },
    );
  }
  return { open, changeOpen, apply, filters: open ? draft : live };
}

function useFilterState(
  knownDeviceIds: ReadonlySet<string> | null,
  params: URLSearchParams,
  setParams: (
    change: (current: URLSearchParams) => URLSearchParams,
    options: { replace: boolean },
  ) => void,
) {
  const tabParam = params.get(TAB_PARAM);
  // Old links used a dedicated tab for conversations needing a reply.
  const tab: InboxTab =
    isInboxTab(tabParam) && tabParam !== "waiting" ? tabParam : "all";
  const replyParam =
    tabParam === "waiting" ? "waiting" : params.get(REPLY_PARAM);
  const reply =
    replyParam === "waiting" || replyParam === "sent" ? replyParam : undefined;
  const serviceParam = params.get(SERVICE_PARAM);
  const service =
    serviceParam === "open" || serviceParam === "closed"
      ? serviceParam
      : undefined;
  const windowParam = params.get(WINDOW_PARAM);
  const window =
    windowParam === "open" || windowParam === "closed"
      ? windowParam
      : undefined;
  const rawSector = params.get(SECTOR_PARAM);
  const sectorId =
    rawSector &&
    (rawSector === "none" ||
      /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(
        rawSector,
      ))
      ? rawSector
      : undefined;
  const owner = params.get(ASSIGNEE_PARAM);
  const assignee = useMemo(() => parseAssignee(owner), [owner]);
  const periodParam = params.get(PERIOD_PARAM);
  const period: InboxPeriod | null = isInboxPeriod(periodParam)
    ? periodParam
    : null;
  const fromDay = period === "custom" ? parseDay(params.get(FROM_PARAM)) : null;
  const toDay = period === "custom" ? parseDay(params.get(TO_PARAM)) : null;
  // "Today" moves on with the day: the range is computed again past midnight.
  const today = dayOf(new Date());
  const range = useMemo(
    () => rangeOf(period, fromDay, toDay, new Date(`${today}T12:00:00`)),
    [period, fromDay, toDay, today],
  );
  const [channel, setChannel] = useState<DeviceType | null>(null);
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search.trim(), SEARCH_DEBOUNCE_MS);

  const chosenKey = params.getAll(DEVICE_PARAM).join(",");
  const deviceIds = useMemo(
    () =>
      [...new Set(chosenKey ? chosenKey.split(",") : [])]
        .filter((id) => !knownDeviceIds || knownDeviceIds.has(id))
        .sort(),
    [chosenKey, knownDeviceIds],
  );
  const selectedChatId = params.get(CHAT_PARAM);

  const update = useCallback(
    (change: (next: URLSearchParams) => void, replace = true) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (next.get(TAB_PARAM) === "waiting") {
            next.delete(TAB_PARAM);
            next.set(REPLY_PARAM, "waiting");
          }
          change(next);
          return next;
        },
        { replace },
      ),
    [setParams],
  );

  // From the URL as it is when the change applies: two quick toggles both
  // count.
  const toggleDevice = useCallback(
    (id: string) =>
      update((next) => {
        const ids = next.getAll(DEVICE_PARAM);
        next.delete(DEVICE_PARAM);
        const kept = ids.filter((other) => other !== id);
        for (const other of kept.length < ids.length ? kept : [...ids, id]) {
          next.append(DEVICE_PARAM, other);
        }
      }),
    [update],
  );
  const setTab = useCallback(
    (value: InboxTab) =>
      update((next) =>
        value === "all" ? next.delete(TAB_PARAM) : next.set(TAB_PARAM, value),
      ),
    [update],
  );
  const setChoice = (key: string, value?: string) =>
    update((next) => (value ? next.set(key, value) : next.delete(key)));
  const setAssignee = (value?: InboxAssigneeFilter) =>
    setChoice(ASSIGNEE_PARAM, assigneeKey(value));
  const setReply = (value?: InboxReply) => setChoice(REPLY_PARAM, value);
  const setService = (value?: "open" | "closed") =>
    setChoice(SERVICE_PARAM, value);
  const setWindow = (value?: InboxWindow) => setChoice(WINDOW_PARAM, value);
  /** A preset, `custom` (its days come with `setDays`), or `null`: any date. */
  const setPeriod = useCallback(
    (value: InboxPeriod | null) =>
      update((next) => {
        next.delete(FROM_PARAM);
        next.delete(TO_PARAM);
        if (value === null) next.delete(PERIOD_PARAM);
        else next.set(PERIOD_PARAM, value);
      }),
    [update],
  );
  /** The days of the custom period (`YYYY-MM-DD`); an empty one is open. */
  const setDays = useCallback(
    (from: string, to: string) =>
      update((next) => {
        next.set(PERIOD_PARAM, "custom");
        for (const [key, day] of [
          [FROM_PARAM, parseDay(from)],
          [TO_PARAM, parseDay(to)],
        ] as const) {
          if (day) next.set(key, day);
          else next.delete(key);
        }
      }),
    [update],
  );
  const clear = useCallback(() => {
    setChannel(null);
    setSearch("");
    update((next) => {
      for (const key of FILTER_KEYS) {
        next.delete(key);
      }
    });
  }, [update]);

  // Opening the first chat is a step "back" undoes (on a phone, the list
  // comes back); moving from one chat to another is not. Read through a ref,
  // so the callback (and every line that takes it) does not change with the
  // selection.
  const isOpen = useRef(selectedChatId !== null);
  useEffect(() => {
    isOpen.current = selectedChatId !== null;
  }, [selectedChatId]);
  const openChat = useCallback(
    (chatId: string) =>
      update((next) => next.set(CHAT_PARAM, chatId), isOpen.current),
    [update],
  );
  const closeChat = useCallback(
    () => update((next) => next.delete(CHAT_PARAM)),
    [update],
  );

  const filter = useMemo<InboxFilter>(
    () => ({
      tab,
      channel,
      deviceIds,
      ...(sectorId && { sectorId }),
      ...(assignee && { assignee }),
      ...(reply && { reply }),
      ...(window && { window }),
      ...(service && { service }),
      search: debouncedSearch,
      from: range.from,
      to: range.to,
    }),
    [
      tab,
      channel,
      deviceIds,
      debouncedSearch,
      range,
      assignee,
      sectorId,
      reply,
      service,
      window,
    ],
  );

  return {
    filter,
    search,
    setSearch,
    setTab,
    setChannel,
    setSector: (id?: string) => setChoice(SECTOR_PARAM, id),
    setAssignee,
    setReply,
    setService,
    setWindow,
    toggleDevice,
    period,
    /** The days of a custom period, as the URL has them. */
    days: { from: fromDay, to: toDay },
    setPeriod,
    setDays,
    clear,
    /** Anything narrower than every chat. */
    isFiltered:
      tab !== "all" ||
      !!sectorId ||
      !!assignee ||
      !!reply ||
      !!window ||
      !!service ||
      channel !== null ||
      deviceIds.length > 0 ||
      period !== null ||
      debouncedSearch !== "",
    selectedChatId,
    openChat,
    closeChat,
  };
}
