import { eventColor } from "@/shared/utils/date/calendar";
import { useState, useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { CalendarSettingsDTO, CalendarStatus } from "@kacto/shared-types";
import { useContactQuery } from "@/modules/contacts";
import { useFormState } from "@/shared/hooks/useFormState";
import { useDebounce } from "@/shared/hooks/useDebounce";
import { useNotify } from "@/shared/hooks/useNotify";
import type { CalendarSeed } from "@/shared/context/calendar";
import {
  defaultSchedule,
  toScheduledAt,
} from "@/shared/utils/date/scheduleInput";
import {
  useAvailabilityQuery,
  useCheckQuery,
} from "../application/queries/useCalendar";
import { useSaveEventMutation } from "../application/mutations/useCalendarMutations";
import { validTime, validDay, validDuration, today } from "../utils/calendar";
import type { useCalendarOptions } from "./useCalendarOptions";

export function useEventEditor(
  seed: CalendarSeed,
  onClose: () => void,
  settings: CalendarSettingsDTO | undefined,
  options: ReturnType<typeof useCalendarOptions>,
) {
  const { t, i18n } = useTranslation("calendar");
  const { showError, showSuccess, showWarning } = useNotify();
  const { event } = seed;
  const { contacts, admin, self, others } = options;
  const [view, setView] = useState<"browse" | "choose" | "editor">(
    seed.slots ? "browse" : "editor",
  );
  const slots = view !== "editor";
  const setSlots = (show: boolean) => setView(show ? "choose" : "editor");
  const defaultTime = defaultSchedule();
  const originalContact = event?.contactId ?? seed.contactId ?? null;
  const {
    formData: draft,
    setField,
    validate,
    errors,
    isDirty,
  } = useFormState(
    {
      color: event ? eventColor(event) : null,
      title: event?.title ?? "",
      day: event?.day ?? seed.day ?? (slots ? today() : defaultTime.date),
      start: event?.start ?? seed.start ?? defaultTime.time,
      duration: event?.duration ?? null,
      userId: event
        ? event.userId
        : seed.userId === null
          ? null
          : admin && seed.userId
            ? seed.userId
            : self,
      contactId: contacts ? originalContact : null,
      status: event?.status ?? ("scheduled" as CalendarStatus),
      invite: false,
    },
    { title: (v) => (v.trim() ? null : t("required")) },
  );
  const userId =
    !event &&
    draft.userId &&
    draft.userId !== self &&
    !others.some((p) => p.id === draft.userId)
      ? self
      : draft.userId;
  const preferred =
    userId === self
      ? settings?.personal?.duration
      : others.find((p) => p.id === userId)?.duration;
  const duration =
    draft.duration ?? preferred ?? settings?.account.duration ?? 0;
  const data = { ...draft, userId, duration };
  const { day, start, contactId, status } = data;
  const contact = useContactQuery(contactId, contacts);
  const valid = !!settings && validTime(data);
  const active = status !== "cancelled";
  const eventId = event?.id;
  const input = useMemo(
    () => ({ day, start, duration, userId, contactId, eventId }),
    [day, start, duration, userId, contactId, eventId],
  );
  const debounced = useDebounce(input, 200);
  const checking = !!userId && valid && active && !slots;
  const check = useCheckQuery(debounced, checking && debounced === input);
  const availability = useAvailabilityQuery(
    { userId: userId ?? self, day, duration, eventId },
    slots && !!userId && validDay(day) && validDuration(duration),
  );
  const occupied = checking && input === debounced && check.data?.occupied;
  const warning = checking && input === debounced && check.data?.contactBusy;
  const invalidatesInvitation =
    event?.invited &&
    (event.title !== data.title.trim() ||
      event.status !== status ||
      event.userId !== userId ||
      event.day !== day ||
      event.start !== start ||
      event.duration !== duration ||
      (event.contactId ?? null) !== contactId);
  const canInvite =
    !!contact.data?.email &&
    status === "scheduled" &&
    valid &&
    Date.parse(toScheduledAt({ date: day, time: start }) ?? "") > Date.now();
  const save = useSaveEventMutation();
  function submit() {
    if (!validate() || !valid || occupied || save.isPending || slots) return;
    const dealId =
      originalContact === contactId ? (event?.dealId ?? seed.dealId) : null;
    save.mutate(
      {
        id: eventId,
        input: {
          ...data,
          color: data.color ?? eventColor({ id: crypto.randomUUID() }),
          dealId,
          version: event?.version,
          invite: data.invite && canInvite,
        },
      },
      {
        onSuccess: (result) => {
          if (result.invitation === "failed") showWarning(t("failed"));
          else
            showSuccess(t(result.invitation === "queued" ? "sent" : "saved"));
          if (result.contactBusy && !warning && active)
            showWarning(t("warning"));
          onClose();
        },
        onError: (err) => showError(err),
      },
    );
  }
  const choices = [
    { value: self, label: t("mine") },
    ...others.map((m) => ({ value: m.id, label: m.name })),
    ...(!slots ? [{ value: "account", label: t("account") }] : []),
  ];
  return {
    t,
    language: i18n.language,
    data,
    choices,
    changeOwner: (id: string | null) => setField("userId", id),
    changeDuration: (duration: number) => setField("duration", duration),
    contact,
    canInvite,
    invalidatesInvitation,
    view,
    slots,
    setSlots,
    errors,
    setField,
    availability,
    occupied,
    warning,
    valid,
    submit,
    save,
    isDirty,
  };
}
