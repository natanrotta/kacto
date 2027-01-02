import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { useContactEventsQuery } from "../application/queries/useContactEvents";
import {
  clock,
  dateLabel,
  eventColor,
  minutes,
} from "@/shared/utils/date/calendar";

export function useContactCalendar(contactId: string) {
  const { t, i18n } = useTranslation("calendar");
  const query = useContactEventsQuery(contactId);
  const events = useMemo(
    () =>
      query.data?.pages.flatMap((page) =>
        page.events.map((event) => ({
          id: event.id,
          title: event.title,
          color: eventColor(event),
          owner: event.userId ? event.userName : t("account"),
          status: event.status,
          date: dateLabel(event.day, i18n.language),
          time: `${event.start} – ${clock(minutes(event.start) + event.duration)}`,
        })),
      ),
    [query.data, t, i18n.language],
  );
  return { query, events, t };
}
