import { useState } from "react";

import { useTranslation } from "react-i18next";
import { CUSTOM_FIELD_TYPES, type CustomFieldType } from "@kacto/shared-types";

import type { TemplateEditorState } from "@/modules/custom-fields/hooks/useTemplateEditor";
import type { FieldDraft } from "@/modules/custom-fields/utils/templateDraft";

import {
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { sortableKeyboardCoordinates } from "@dnd-kit/sortable";

import type { TypeFilter } from "@/modules/custom-fields/utils/fieldTypes";

export interface TemplateFieldsPanelProps {
  editor: TemplateEditorState;
  onAdd: (type?: CustomFieldType) => void;
  onEdit: (field: FieldDraft) => void;
  onRemove: (field: FieldDraft) => void;
}
export function useTemplateFieldsPanelController({
  editor,
  onAdd,
  onEdit,
  onRemove,
}: TemplateFieldsPanelProps) {
  const { t } = useTranslation("customFields");
  const { errors, moveFieldBy } = editor;
  const { fields } = editor.draft;
  const [chosen, setChosen] = useState<TypeFilter>("ALL");
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );
  const types = CUSTOM_FIELD_TYPES.filter((type) =>
    fields.some((field) => field.type === type),
  );
  // The last field of the type chosen may be gone.
  const filter =
    chosen !== "ALL" && types.includes(chosen) ? chosen : ("ALL" as const);
  const shown =
    filter === "ALL" ? fields : fields.filter(({ type }) => type === filter);
  const required = fields.filter(({ isRequired }) => isRequired).length;
  return {
    onAdd,
    onEdit,
    onRemove,
    t,
    errors,
    moveFieldBy,
    fields,
    setChosen,
    sensors,
    types,
    filter,
    shown,
    required,
  };
}
