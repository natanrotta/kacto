import type { CalendarStatus } from "@kacto/shared-types";
import { StatusBadge, type StatusTone } from "@/design-system/data/StatusBadge";
import { EmptyState } from "@/design-system/feedback/EmptyState";
import { FiCalendar } from "@/design-system/foundations/icons";
import { useContactCalendar } from "../hooks/useContactCalendar";
import { ContactRecordCard, ContactRecordList } from "./ContactRecordCards";

const STATUS_TONE: Record<CalendarStatus, StatusTone> = {
  scheduled: "scheduled",
  confirmed: "info",
  completed: "success",
  no_show: "error",
  cancelled: "neutral",
};

export function ContactCalendarTab({ contactId }: { contactId: string }) {
  const { query, events, t } = useContactCalendar(contactId);
  return (
    <ContactRecordList
      name="contact-calendar"
      query={query}
      error={{
        title: t("loadError"),
        description: t("contactRetry"),
        retryLabel: t("retry"),
      }}
      empty={
        <EmptyState
          size="sm"
          icon={FiCalendar}
          title={t("contactEmpty")}
          description={t("contactHint")}
        />
      }
    >
      {(events ?? []).map((event) => (
        <ContactRecordCard
          key={event.id}
          name="contact-calendar-event"
          icon={<FiCalendar />}
          color={event.color}
          context={event.owner}
          title={event.title}
          detail={`${event.date} · ${event.time}`}
        >
          <StatusBadge
            status={STATUS_TONE[event.status]}
            label={t(event.status)}
          />
        </ContactRecordCard>
      ))}
    </ContactRecordList>
  );
}
