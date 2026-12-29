import { useMemo, useRef, useState } from "react";

import { useTranslation } from "react-i18next";
import { useFeature } from "@/core/access/FeatureContext";

import {
  type Contact,
  type TagWithCount,
  useContactsInfiniteQuery,
} from "@/modules/contacts";
import {
  CONTACT_PAGE_SIZE,
  contactSearchFilter,
} from "@/modules/pipeline/utils/contactPicker";

import { useDebounce } from "@/shared/hooks/useDebounce";

export interface ContactPickerProps {
  tags: TagWithCount[];
  value: Contact | null;
  onChange: (contact: Contact) => void;
  isInvalid?: boolean;
}
export function useContactPickerController({
  tags,
  value,
  onChange,
  isInvalid,
}: ContactPickerProps) {
  const { t } = useTranslation("pipeline");
  const canCreate = useFeature("CONTACTS");
  const pending = useRef<string | undefined>(undefined);
  const [draft, setDraft] = useState<string>();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const debounced = useDebounce(search, 300).trim();
  const contacts = useContactsInfiniteQuery(
    contactSearchFilter(debounced),
    open,
    CONTACT_PAGE_SIZE,
  );
  const rows = useMemo(
    () => contacts.data?.pages.flatMap((page) => page.contacts) ?? [],
    [contacts.data],
  );
  return {
    tags,
    value,
    onChange,
    isInvalid,
    t,
    canCreate,
    pending,
    draft,
    setDraft,
    open,
    setOpen,
    search,
    setSearch,
    contacts,
    rows,
  };
}
