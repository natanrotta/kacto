import { useState } from "react";
import { useBreakpointValue } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { type CustomFieldType } from "@kacto/shared-types";
import type { CustomFieldTemplateDetail } from "@/modules/custom-fields/domain/entities/CustomField";

import { useTemplateEditor } from "@/modules/custom-fields/hooks/useTemplateEditor";
import type { FieldDraft } from "@/modules/custom-fields/utils/templateDraft";

export interface TemplateEditorProps {
  /** `null` for a new one. */
  template: CustomFieldTemplateDetail | null;
  onCancel?: () => void;
  onSaved: (id: string) => void;
  onCreated?: (id: string) => void;
}
export function useTemplateEditorController({
  template,
  onSaved,
  onCreated,
  onCancel,
}: TemplateEditorProps) {
  const { t } = useTranslation("customFields");
  const compact = useBreakpointValue({ base: true, sm: false });
  const [isPreviewing, setPreviewing] = useState(false);
  // `field: null` is a new one; the number mounts a fresh modal each time.
  const [editing, setEditing] = useState<{
    type?: CustomFieldType;
    field: FieldDraft | null;
    key: number;
  }>({ field: null, key: 0 });
  const [isFieldOpen, setFieldOpen] = useState(false);
  const [removing, setRemoving] = useState<FieldDraft | null>(null);
  const editor = useTemplateEditor(
    template,
    onSaved,
    onCreated,
    !!onCancel || isFieldOpen || isPreviewing || !!removing,
  );
  const { saved, current, draft, isDirty, isSaving } = editor;
  const isArchived = saved?.isArchived ?? false;
  const openField = (field: FieldDraft | null, type?: CustomFieldType) => {
    setEditing(({ key }) => ({ field, type, key: key + 1 }));
    setFieldOpen(true);
  };
  return {
    onCancel,
    t,
    compact,
    isPreviewing,
    setPreviewing,
    editing,
    isFieldOpen,
    setFieldOpen,
    removing,
    setRemoving,
    editor,
    saved,
    current,
    draft,
    isDirty,
    isSaving,
    isArchived,
    openField,
  };
}
