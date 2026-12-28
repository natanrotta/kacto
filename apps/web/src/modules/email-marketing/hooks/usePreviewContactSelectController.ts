import { useMemo, useState } from "react";

import { useTranslation } from "react-i18next";

import {
  NO_CAMPAIGN_FILTER,
  useContactsInfiniteQuery,
  type Contact,
  type ContactFilter,
} from "@/modules/contacts";

import { useDebounce } from "@/shared/hooks/useDebounce";

/** The search finds the rest. */
const SHOWN = 20;

const filterOf = (search: string): ContactFilter => ({
  search,
  tagIds: [],
  tagMatch: "any",
  email: "with",
  createdFrom: null,
  createdTo: null,
  campaigns: NO_CAMPAIGN_FILTER,
});

export interface PreviewContactSelectProps {
  /** `null`: the signed-in member's own data. */
  value: Contact | null;
  onChange: (contact: Contact | null) => void;
}
export function usePreviewContactSelectController({
  value,
  onChange,
}: PreviewContactSelectProps) {
  const { t } = useTranslation("emailMarketing");
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const debounced = useDebounce(search, 300).trim();
  const contacts = useContactsInfiniteQuery(filterOf(debounced), open, SHOWN);
  const rows = useMemo(
    () => contacts.data?.pages[0]?.contacts ?? [],
    [contacts.data],
  );
  const close = () => {
    setOpen(false);
    setSearch("");
  };
  const options = [
    ...(debounced
      ? []
      : [{ id: "me", name: t("variables.me"), email: null, contact: null }]),
    ...rows.map((contact) => ({ ...contact, contact })),
  ];
  return {
    value,
    onChange,
    t,
    open,
    setOpen,
    search,
    setSearch,
    debounced,
    contacts,
    rows,
    close,
    options,
  };
}
