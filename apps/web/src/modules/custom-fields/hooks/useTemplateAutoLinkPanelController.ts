import { useTranslation } from "react-i18next";

import { useAuth } from "@/modules/auth";
import { useCustomFieldTemplatesQuery } from "@/modules/custom-fields/application/queries/useCustomFieldTemplates";

import type { TemplateEditorState } from "@/modules/custom-fields/hooks/useTemplateEditor";

export function useTemplateAutoLinkPanelController({
  editor,
}: {
  editor: TemplateEditorState;
}) {
  const { t } = useTranslation("customFields");
  const { draft, saved, change } = editor;
  const features = useAuth().user?.active?.features;
  const { data: templates = [] } = useCustomFieldTemplatesQuery();
  return { t, draft, saved, change, features, templates };
}
