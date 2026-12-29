import { useMemo, useState } from "react";

import { useTranslation } from "react-i18next";

import type { Tag } from "@/modules/contacts/domain/entities/Contact";

import { useTagsInfiniteQuery } from "@/modules/contacts/application/queries/useTags";
import { useCreateTagMutation } from "@/modules/contacts/application/mutations/useTagsMutations";

import { useDebounce } from "@/shared/hooks/useDebounce";
import { useNotify } from "@/shared/hooks/useNotify";

export interface TagPickerProps {
  label: string;
  placeholder: string;
  /** The ids of the tags chosen. */
  value: string[];
  onChange: (tagIds: string[]) => void;
  /** Tags already known (the account's), so a chosen one shows its chip
   *  before its page is read. */
  known?: Tag[];
  /** Tags not offered (the contact's own, on a deal). */
  exclude?: ReadonlySet<string>;
  "data-cy"?: string;
}
export function useTagPickerController({
  label,
  placeholder,
  value,
  onChange,
  known = [],
  exclude,
  "data-cy": dataCy,
}: TagPickerProps) {
  const { t } = useTranslation("contacts");
  const { showError } = useNotify();
  const [search, setSearch] = useState("");
  const debounced = useDebounce(search, 250).trim();
  const [isOpen, setOpen] = useState(false);
  const page = useTagsInfiniteQuery(debounced, isOpen);
  const create = useCreateTagMutation();
  // Tags met while picking: a chip keeps its label after its page is gone.
  const [met, setMet] = useState<Record<string, Tag>>({});
  const items = useMemo(
    () =>
      (page.data?.pages.flatMap((item) => item.tags) ?? []).filter(
        (tag) => !exclude?.has(tag.id),
      ),
    [page.data, exclude],
  );
  const byId = useMemo(() => {
    const map = new Map<string, Tag>(Object.entries(met));
    for (const tag of known) map.set(tag.id, tag);
    for (const tag of items) map.set(tag.id, tag);
    return map;
  }, [known, items, met]);
  const chosen = value.flatMap((id) => {
    const tag = byId.get(id);
    return tag ? [tag] : [];
  });

  const toggle = (tag: Tag) => {
    setMet((current) => ({ ...current, [tag.id]: tag }));
    onChange(
      value.includes(tag.id)
        ? value.filter((id) => id !== tag.id)
        : [...value, tag.id],
    );
  };
  return {
    label,
    placeholder,
    value,
    known,
    dataCy,
    t,
    showError,
    search,
    setSearch,
    setOpen,
    page,
    create,
    met,
    items,
    chosen,
    toggle,
  };
}
