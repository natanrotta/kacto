import { useRecoverMessages } from "../application/mutations/useMergeContacts";
import { useNotify } from "@/shared/hooks/useNotify";
import { useTranslation } from "react-i18next";

import { useContactIdentitiesQuery } from "@/modules/contacts/application/queries/useContactIdentities";

export function useContactIdentitiesTabController({
  contactId,
}: {
  contactId: string;
}) {
  const { t } = useTranslation(["contacts", "common"]);
  const query = useContactIdentitiesQuery(contactId);
  const mutation = useRecoverMessages(contactId);
  const { showSuccess, showInfo } = useNotify();
  function recover() {
    mutation.mutate(undefined, {
      onSuccess: (count) => {
        if (count) showSuccess(t("identities.recovered", { total: count }));
        else showInfo(t("identities.changed"));
      },
    });
  }
  return { t, query, recover, recovering: mutation.isPending };
}
