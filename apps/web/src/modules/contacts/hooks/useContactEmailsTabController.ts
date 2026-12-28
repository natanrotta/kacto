import { useTranslation } from "react-i18next";

import { useContactEmailsQuery } from "@/modules/contacts/application/queries/useContactEmails";

export function useContactEmailsTabController({
  contactId,
}: {
  contactId: string;
}) {
  const { t } = useTranslation("contacts");
  const query = useContactEmailsQuery(contactId);
  return { t, query };
}
