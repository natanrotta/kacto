import { useDebounce } from "@/shared/hooks/useDebounce";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { AccountScheduledMessageDTO } from "@kacto/shared-types";
import { useNotify } from "@/shared/hooks/useNotify";
import { useAccountScheduled } from "@/modules/conversations/application/queries/useAccountScheduled";
import { useCancelScheduledMessage } from "@/modules/conversations/application/mutations/useScheduledMessagesMutations";

export function useAccountScheduledPanelController() {
  const { t } = useTranslation("conversations");
  const { showSuccess } = useNotify();
  const [search, setSearch] = useState("");
  const term = useDebounce(search.trim(), 250);
  const [days, setDays] = useState<{ from: string | null; to: string | null }>({
    from: null,
    to: null,
  });
  const clearDays = () => setDays({ from: null, to: null });
  const changeDays = (from: string, to: string) =>
    setDays(
      from && to && from > to
        ? { from: to, to: from }
        : { from: from || null, to: to || null },
    );
  const query = useAccountScheduled({
    ...(term && { search: term }),
    ...(days.from && { from: days.from, to: days.to ?? days.from }),
  });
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
    search,
    setSearch,
    days,
    changeDays,
    clearDays,
    filtered: Boolean(term || days.from),
    reset: () => {
      setSearch("");
      clearDays();
    },
    items,
    editing,
    setEditing,
    canceling,
    setCanceling,
    cancel,
    confirm,
  };
}
