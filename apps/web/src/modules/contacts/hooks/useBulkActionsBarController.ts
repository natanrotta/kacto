import { useState, type ReactNode } from "react";
import { useMediaQuery } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";

import type { TagWithCount } from "@/modules/contacts/domain/entities/Contact";

import { type RecordKind } from "@/modules/custom-fields";
import { WIDE_SHELL_QUERY } from "@/shared/constants/layout";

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
  const [wide] = useMediaQuery([WIDE_SHELL_QUERY], { ssr: false });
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
    wide,
    modal,
    setModal,
    prefix,
  };
}
