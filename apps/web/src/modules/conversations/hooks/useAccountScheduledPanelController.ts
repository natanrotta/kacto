import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { AccountScheduledMessageDTO } from "@kacto/shared-types";
import { useNotify } from "@/shared/hooks/useNotify";
import { useAccountScheduled } from "@/modules/conversations/application/queries/useAccountScheduled";
import { useCancelScheduledMessage } from "@/modules/conversations/application/mutations/useScheduledMessagesMutations";

export function useAccountScheduledPanelController() {
  const { t } = useTranslation("conversations");
  const { showSuccess } = useNotify();
  const query = useAccountScheduled();
  const items = [
    ...new Map(
      query.data?.pages
        .flatMap((page) => page.items)
        .map((item) => [item.id, item]),
    ).values(),
  ];
  const [editing, setEditing] = useState<AccountScheduledMessageDTO | null>(
    null,
  );
  const [canceling, setCanceling] = useState<AccountScheduledMessageDTO | null>(
    null,
  );
  const cancel = useCancelScheduledMessage(canceling?.chatId ?? "");
  const confirm = () => {
    if (canceling)
      cancel.mutate(canceling.id, {
        onSuccess: () => showSuccess(t("scheduled.done.canceled")),
        onSettled: () => setCanceling(null),
      });
  };
  return {
    t,
    query,
    items,
    editing,
    setEditing,
    canceling,
    setCanceling,
    cancel,
    confirm,
  };
}
