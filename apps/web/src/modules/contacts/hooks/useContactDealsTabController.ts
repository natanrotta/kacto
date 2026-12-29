import { useTranslation } from "react-i18next";

import { useContactDealsInfiniteQuery } from "@/modules/contacts/application/queries/useContactDeals";

export interface ContactDealsTabProps {
  contactId: string;
  now: number;
}
export function useContactDealsTabController({
  contactId,
  now,
}: ContactDealsTabProps) {
  const { t } = useTranslation("contacts");
  const query = useContactDealsInfiniteQuery(contactId);
  return { now, t, query };
}
