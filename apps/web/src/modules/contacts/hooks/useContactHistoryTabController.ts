import { useState } from "react";

import { useTranslation } from "react-i18next";

import { useContactHistoryQuery } from "@/modules/contacts/application/queries/useContactHistory";
import type { ContactHistoryKind } from "@/modules/contacts/domain/entities/Contact";

export function useContactHistoryTabController({
  contactId,
}: {
  contactId: string;
}) {
  const { t } = useTranslation(["contacts", "activity"]);
  const [kind, setKind] = useState<ContactHistoryKind | null>(null);
  const query = useContactHistoryQuery(contactId, kind);
  return { t, kind, setKind, query };
}
