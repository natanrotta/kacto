import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { CalendarEventDTO } from "@kacto/shared-types";
import { useContactQuery } from "@/modules/contacts";
import { useLoadingPhase } from "@/design-system/motion";
import { useNotify } from "@/shared/hooks/useNotify";
import { useOpenCalendar } from "@/shared/context/calendar";
import {
  eventInput,
  initialView,
  remember,
  today,
  validDay,
  shift,
  period,
  validTime,
  type View,
} from "../utils/calendar";
import { useCalendarOptions } from "./useCalendarOptions";
import { useEventsQuery } from "../application/queries/useCalendar";
import {
  useDeleteEventMutation,
  useSaveEventMutation,
} from "../application/mutations/useCalendarMutations";

type Filters = {
  date: string;
  users: string[];
  status: string;
  search: string;
  contactId: string | null;
};
export function useCalendarController() {
  const { t, i18n } = useTranslation("calendar");
  const open = useOpenCalendar();
  const [draft, setDraft] = useState<Filters | null>(null);
  const { admin, self, others, contacts, members } =
    useCalendarOptions(!!draft);
  const { showError, showWarning, showSuccess } = useNotify();
  const [view, setView] = useState(initialView);
  const [day, setDay] = useState(today);
  const [users, setUsers] = useState(() =>
    admin ? [self] : [self, "account"],
  );
  const [contactId, setContactId] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const contact = useContactQuery(
    draft?.contactId ?? null,
    contacts && !!draft,
  );
  function editFilters(change: Partial<Filters>) {
    setDraft((current) => (current ? { ...current, ...change } : null));
  }
  function applyFilters() {
    if (!draft || !validDay(draft.date) || !draft.users.length) return;
    navigate(draft.date);
    setUsers(draft.users);
    setSearch(draft.search.trim());
    setStatus(draft.status);
    setContactId(draft.contactId);
    setDraft(null);
  }
  const { days, from, to } = useMemo(() => period(day, view), [day, view]);
  const team = users.includes("team");
  const selected = team ? undefined : users.filter((v) => v !== "account");
  const filter = {
    from,
    to,
    userIds: selected,
    team,
    account: users.includes("account"),
    contactId: contactId ?? undefined,
  };
  const query = useEventsQuery(filter);
  const { hasNextPage, isFetching, isError, fetchNextPage } = query;
  useEffect(() => {
    if (hasNextPage && !isFetching && !isError) void fetchNextPage();
  }, [hasNextPage, isFetching, isError, fetchNextPage]);
  const phase = useLoadingPhase(
    query.isPending,
    "primary",
    JSON.stringify(filter),
  );
  const events = useMemo(() => {
    const map = new Map<string, CalendarEventDTO[]>();
    if (phase !== "ready") return map;
    const term = search.trim().toLowerCase();
    for (const page of query.data?.pages ?? [])
      for (const event of page.events) {
        if (
          (status && status !== event.status) ||
          (term && !event.title.toLowerCase().includes(term))
        )
          continue;
        const bucket = map.get(event.day) ?? [];
        bucket.push(event);
        map.set(event.day, bucket);
      }
    return map;
  }, [query.data, status, search, phase]);
  const save = useSaveEventMutation();
  const deletion = useDeleteEventMutation();
  const [deleting, setDeleting] = useState<CalendarEventDTO | null>(null);
  function confirmDelete() {
    if (!deleting?.editable || deletion.isPending) return;
    deletion.mutate(
      { id: deleting.id, version: deleting.version },
      {
        onSuccess: () => {
          setDeleting(null);
          showSuccess(t("deleted"));
        },
        onError: (error) => {
          setDeleting(null);
          showError(error);
        },
      },
    );
  }
  function drop(event: CalendarEventDTO, day: string, start = event.start) {
    if (
      !event.editable ||
      save.isPending ||
      (day === event.day && start === event.start)
    )
      return;
    const input = { ...eventInput(event), day, start };
    if (!validTime(input)) {
      showWarning(t("invalid"));
      return;
    }
    save.mutate(
      { id: event.id, input },
      {
        onSuccess: (result) => {
          if (result.contactBusy) showWarning(t("warning"));
          else showSuccess(t("saved"));
        },
        onError: (error) => showError(error),
      },
    );
  }
  function navigate(date: string) {
    if (validDay(date)) {
      setDay(date);
    }
  }
  function changeView(value: View) {
    remember(value);
    setView(value);
  }
  function choose(values: string[]) {
    if (!values.length || !draft) return;
    const all = values.includes("team") && !draft.users.includes("team");
    editFilters({
      users: values.filter((v) =>
        all
          ? v === "team" || v === "account"
          : v !== "team" ||
            !values.some((x) => x !== "team" && x !== "account"),
      ),
    });
  }
  const owner =
    users.length === 1 && !team
      ? users[0] === "account"
        ? null
        : users[0]
      : self;
  function create(date?: string, start?: string, slots = false) {
    open?.({
      day: date ?? (from <= today() && today() <= to ? undefined : day),
      start,
      contactId: contactId ?? undefined,
      userId: slots && !owner ? self : owner,
      slots,
    });
  }
  return {
    t,
    language: i18n.language,
    open,
    admin,
    self,
    others,
    contacts,
    members,
    view,
    changeView,
    day,
    draft,
    editFilters,
    applyFilters,
    openFilters: () =>
      setDraft({ date: day, users, status, search, contactId }),
    closeFilters: () => setDraft(null),
    clearFilters: () =>
      setDraft({
        date: day,
        users: admin ? [self] : [self, "account"],
        status: "",
        search: "",
        contactId: null,
      }),
    navigate,
    shiftBy: (n: number) => navigate(shift(day, view, n)),
    users,
    choose,
    contactId,
    status,
    search,
    contact,
    days,
    from,
    to,
    query,
    phase,
    events,
    deleting,
    setDeleting,
    confirmDelete,
    isDeleting: deletion.isPending,
    drop,
    create,
  };
}
export type CalendarModel = ReturnType<typeof useCalendarController>;
