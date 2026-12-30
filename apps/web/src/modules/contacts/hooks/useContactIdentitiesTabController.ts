import { useTranslation } from "react-i18next";

import { useContactIdentitiesQuery } from "@/modules/contacts/application/queries/useContactIdentities";

export function useContactIdentitiesTabController({
  contactId,
}: {
  contactId: string;
}) {
  const { t } = useTranslation(["contacts", "common"]);
  const query = useContactIdentitiesQuery(contactId);
  return { t, query };
}
