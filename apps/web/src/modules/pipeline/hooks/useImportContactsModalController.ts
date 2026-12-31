import { useMemo, useState } from "react";

import { useTranslation } from "react-i18next";
import { MAX_CONTACTS_PER_BATCH } from "@kacto/shared-types";

import {
  type ContactFilter,
  NO_CAMPAIGN_FILTER,
  type TagWithCount,
  useContactsInfiniteQuery,
} from "@/modules/contacts";
import type { PipelineDetail } from "@/modules/pipeline/domain/entities/Pipeline";
import { useImportDealsMutation } from "@/modules/pipeline/application/mutations/usePipelineDealsMutations";

import { CONTACT_PAGE_SIZE } from "@/modules/pipeline/utils/contactPicker";

import { useDebounce } from "@/shared/hooks/useDebounce";
import { useNotify } from "@/shared/hooks/useNotify";

export interface ImportContactsModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** The origin they go in. Mount one modal per opening. */
  detail: PipelineDetail;
  tags: TagWithCount[];
}
export function useImportContactsModalController({
  isOpen,
  onClose,
  detail,
  tags,
}: ImportContactsModalProps) {
  const { t } = useTranslation("pipeline");
  const { showError } = useNotify();
  const openStages = useMemo(
    () => detail.stages.filter((stage) => stage.kind !== "EXIT"),
    [detail.stages],
  );
  const [stageId, setStageId] = useState(openStages[0]?.id ?? "");
  const [search, setSearch] = useState("");
  const debounced = useDebounce(search, 300).trim();
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set());
  /** Every contact the filter matches, not the ones checked. */
  const [everyone, setEveryone] = useState(false);

  const filter = useMemo<ContactFilter>(
    () => ({
      search: debounced,
      tagIds,
      tagMatch: "any",
      email: "any",
      createdFrom: null,
      createdTo: null,
      campaigns: NO_CAMPAIGN_FILTER,
    }),
    [debounced, tagIds],
  );
  const contacts = useContactsInfiniteQuery(filter, isOpen, CONTACT_PAGE_SIZE);
  const rows = useMemo(
    () => contacts.data?.pages.flatMap((page) => page.contacts) ?? [],
    [contacts.data],
  );
  const total = contacts.data?.pages[0]?.total ?? 0;
  const importDeals = useImportDealsMutation(detail.pipeline.id);

  const count = everyone ? total : picked.size;
  const isFull = !everyone && picked.size >= MAX_CONTACTS_PER_BATCH;
  // "Everyone" is the search as the list shows it: never one still typed.
  const isSettling = everyone && search.trim() !== debounced;

  const toggle = (id: string) => {
    const current = new Set(picked);
    if (current.has(id)) current.delete(id);
    else if (current.size < MAX_CONTACTS_PER_BATCH) current.add(id);
    setPicked(current);
  };
  const toggleTag = (tagId: string) =>
    setTagIds((current) =>
      current.includes(tagId)
        ? current.filter((id) => id !== tagId)
        : [...current, tagId],
    );

  const submit = () => {
    if (count === 0 || count > MAX_CONTACTS_PER_BATCH || isSettling) return;
    importDeals.mutate(
      everyone
        ? {
            stageId,
            filter: {
              ...(debounced ? { search: debounced } : {}),
              ...(tagIds.length > 0 ? { tagIds } : {}),
            },
          }
        : { stageId, contactIds: [...picked] },
      {
        onSuccess: onClose,
        onError: (error) => showError(error),
      },
    );
  };
  return {
    isOpen,
    onClose,
    detail,
    tags,
    t,
    openStages,
    stageId,
    setStageId,
    search,
    setSearch,
    tagIds,
    setTagIds,
    picked,
    setPicked,
    everyone,
    setEveryone,
    contacts,
    rows,
    total,
    importDeals,
    count,
    isFull,
    isSettling,
    toggle,
    toggleTag,
    submit,
  };
}
