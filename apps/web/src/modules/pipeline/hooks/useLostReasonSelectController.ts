import { useMemo, useState } from "react";

import { useTranslation } from "react-i18next";
import type { LostReason } from "@/modules/pipeline/domain/entities/Pipeline";
import { useLostReasonsInfiniteQuery } from "@/modules/pipeline/application/queries/usePipelineDeals";
import { useCreateLostReasonMutation } from "@/modules/pipeline/application/mutations/usePipelineDealsMutations";

import { useDebounce } from "@/shared/hooks/useDebounce";

export interface LostReasonSelectProps {
  value: LostReason | null;
  onChange: (reason: LostReason) => void;
}
export function useLostReasonSelectController({
  value,
  onChange,
}: LostReasonSelectProps) {
  const { t } = useTranslation("pipeline");
  const [search, setSearch] = useState("");
  const debounced = useDebounce(search, 250).trim();
  const [isOpen, setOpen] = useState(false);
  const page = useLostReasonsInfiniteQuery(debounced, isOpen);
  const create = useCreateLostReasonMutation();
  const items = useMemo(
    () => page.data?.pages.flatMap((item) => item.reasons) ?? [],
    [page.data],
  );
  return {
    value,
    onChange,
    t,
    search,
    setSearch,
    setOpen,
    page,
    create,
    items,
  };
}
