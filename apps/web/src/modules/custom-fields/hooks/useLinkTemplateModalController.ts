import { startTransition, useState } from "react";

import { useTranslation } from "react-i18next";
import { MAX_CUSTOM_TEMPLATES_PER_RECORD } from "@pingo/shared-types";
import { useCustomFieldTemplatesQuery } from "@/modules/custom-fields/application/queries/useCustomFieldTemplates";
import type { RecordKind } from "@/modules/custom-fields/domain/entities/CustomField";
import { searchTemplates } from "@/modules/custom-fields/utils/templateSearch";

export interface LinkTemplateModalProps {
  kind: RecordKind;
  linkedIds: string[];
  isOpen: boolean;
  isLoading: boolean;
  onClose: () => void;
  onLink: (templateIds: string[]) => void;
}
export function useLinkTemplateModalController({
  kind,
  linkedIds,
  isOpen,
  isLoading,
  onClose,
  onLink,
}: LinkTemplateModalProps) {
  const { t } = useTranslation("customFields");
  const [creating, setCreating] = useState(false);
  // Keep the current dialog visible until the editor is ready.
  const openEditor = () => startTransition(() => setCreating(true));
  const [search, setSearch] = useState("");
  const [chosen, setChosen] = useState<string[]>([]);
  const query = useCustomFieldTemplatesQuery({
    enabled: isOpen,
    isFresh: true,
  });
  const usable = (query.data ?? []).filter((item) => !item.isArchived);
  const available = usable.filter((item) => !linkedIds.includes(item.id));
  // After a partial failure only retry selections that are still available.
  const picked = chosen.filter((id) =>
    available.some((item) => item.id === id),
  );
  const free = MAX_CUSTOM_TEMPLATES_PER_RECORD - linkedIds.length;
  const isFull = picked.length >= free;
  const offered = searchTemplates(available, search);
  const toggle = (id: string) =>
    setChosen((current) =>
      current.includes(id)
        ? current.filter((each) => each !== id)
        : [...current, id],
    );

  const empty = query.isSuccess && available.length === 0;
  const createFirst = empty && !isFull && !isLoading;
  return {
    kind,
    isOpen,
    isLoading,
    onClose,
    onLink,
    t,
    creating,
    setCreating,
    openEditor,
    search,
    setSearch,
    setChosen,
    query,
    usable,
    available,
    picked,
    free,
    isFull,
    offered,
    toggle,
    empty,
    createFirst,
  };
}
