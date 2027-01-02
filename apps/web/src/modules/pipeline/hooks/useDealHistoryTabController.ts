import { useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { dayRangeOf } from "@/shared/utils/date/dayRange";
import { searchActivity } from "@/modules/activity";
import { useDealHistoryQuery } from "@/modules/pipeline/application/queries/usePipelineDeals";

export interface DealHistoryTabProps {
  pipelineId: string;
  dealId: string;
  note: string;
  onNoteChange: (text: string) => void;
  isAdding: boolean;
  onAdd: () => Promise<boolean>;
}

const noRange = { from: null, to: null };

export function useDealHistoryTabController({
  pipelineId,
  dealId,
  note,
  onNoteChange,
  onAdd,
}: DealHistoryTabProps) {
  const { t } = useTranslation(["pipeline", "common"]);
  const { t: translateEvent } = useTranslation([
    "activity",
    "common",
    "contacts",
  ]);
  const [search, setSearch] = useState("");
  const [range, setRange] = useState<{
    from: string | null;
    to: string | null;
  }>(noRange);
  const [writing, setWriting] = useState(!!note);
  const trigger = useRef<HTMLButtonElement>(null);
  const editor = useRef<HTMLTextAreaElement>(null);
  const start = () => {
    if (writing) editor.current?.focus();
    else setWriting(true);
  };
  const { from, to } = dayRangeOf(range.from, range.to ?? range.from);
  const query = useDealHistoryQuery(pipelineId, dealId, {
    ...(from && { from }),
    ...(to && { to }),
  });
  const data = useMemo(
    () => searchActivity(query.data, search, translateEvent),
    [query.data, search, translateEvent],
  );
  const filtered = Boolean(search.trim() || from || to);
  const clear = () => {
    setSearch("");
    setRange(noRange);
  };
  const close = () => {
    setWriting(false);
    trigger.current?.focus();
  };
  const save = async () => {
    if (await onAdd()) {
      clear();
      close();
    }
  };
  const cancel = () => {
    onNoteChange("");
    close();
  };
  return {
    t,
    query,
    data,
    search,
    setSearch,
    range,
    setRange,
    filtered,
    clear,
    writing,
    start,
    trigger,
    editor,
    save,
    cancel,
  };
}
