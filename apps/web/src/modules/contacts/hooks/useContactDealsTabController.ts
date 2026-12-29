import { useTranslation } from "react-i18next";

import { useContactDealsInfiniteQuery } from "@/modules/contacts/application/queries/useContactDeals";

export interface ContactDealsTabProps {
  contactId: string;
  now: number;
  enabled?: boolean;
  inChat?: boolean;
}
export function useContactDealsTabController({
  contactId,
  now,
  enabled,
  inChat,
}: ContactDealsTabProps) {
  const { t } = useTranslation("contacts");
  const query = useContactDealsInfiniteQuery(contactId, enabled, inChat);
  return { now, t, query };
}
