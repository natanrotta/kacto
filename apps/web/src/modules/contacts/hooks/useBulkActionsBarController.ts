import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import type { TagWithCount } from "@/modules/contacts/domain/entities/Contact";

import { type RecordKind } from "@/modules/custom-fields";

export interface BulkActionsBarProps {
  kind: RecordKind;
  ids: ReadonlySet<string>;
  children?: ReactNode;
  onDone: (ids: string[]) => void;
  canTag: boolean;
  tags: TagWithCount[];
  isBusy: boolean;
  onAddTag: (tagId: string) => void;
  onRemoveTag: (tagId: string) => void;
  onDelete: () => void;
  onClear: () => void;
}
export function useBulkActionsBarController({
  kind,
  ids,
  canTag,
  children,
  onDone,
  tags,
  isBusy,
  onAddTag,
  onRemoveTag,
  onDelete,
  onClear,
}: BulkActionsBarProps) {
  const { t } = useTranslation("contacts");
  const { t: fields } = useTranslation("customFields");
  const [modal, setModal] = useState<"link" | "unlink" | null>(null);
  const prefix = kind === "contact" ? "contacts" : "deals";
  return {
    kind,
    ids,
    canTag,
    children,
    onDone,
    tags,
    isBusy,
    onAddTag,
    onRemoveTag,
    onDelete,
    onClear,
    t,
    fields,
    modal,
    setModal,
    prefix,
  };
}
