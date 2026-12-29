import { useState, type ReactNode } from "react";

import { useTranslation } from "react-i18next";
import type { EventOperationsFilter } from "@kacto/shared-types";

import { useEventOperationsQuery } from "@/modules/webhooks/application/queries/useAccountWebhooks";

export function useEventOperationsPanelController({
  account,
  switcher,
}: {
  account: string;
  switcher: ReactNode;
}) {
  const [advanced, setAdvanced] = useState(false);
  const { t, i18n } = useTranslation("webhooks");
  const [view, setView] = useState<EventOperationsFilter["view"]>("queue");
  const [filters, setFilters] = useState<Omit<EventOperationsFilter, "view">>(
    {},
  );
  const [search, setSearch] = useState("");
  const [eventId, setEventId] = useState("");
  const [pages, setPages] = useState<{ before: string; beforeId: string }[]>(
    [],
  );
  const query = useEventOperationsQuery(account, {
    view,
    ...(eventId && { eventId }),
    ...filters,
    ...pages[pages.length - 1],
  });
  const data = query.data;
  const date = (value: string) => new Date(value).toLocaleString(i18n.language);
  const last = data?.items[data.items.length - 1];
  const show = (next: EventOperationsFilter["view"], id = eventId) => {
    setFilters({});
    setView(next);
    setSearch(id);
    setEventId(id);
    setPages([]);
  };
  return {
    switcher,
    advanced,
    setAdvanced,
    t,
    view,
    filters,
    setFilters,
    search,
    setSearch,
    eventId,
    pages,
    setPages,
    query,
    data,
    date,
    last,
    show,
  };
}
