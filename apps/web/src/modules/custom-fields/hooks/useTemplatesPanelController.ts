import { useState } from "react";

import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useCustomFieldTemplatesQuery } from "@/modules/custom-fields/application/queries/useCustomFieldTemplates";
import { useArchiveCustomFieldTemplateMutation } from "@/modules/custom-fields/application/mutations/useCustomFieldTemplatesMutations";
import type { CustomFieldTemplate } from "@/modules/custom-fields/domain/entities/CustomField";
import { templatePath } from "@/modules/custom-fields/utils/templatePath";

import { searchTemplates } from "@/modules/custom-fields/utils/templateSearch";

import { useNotify } from "@/shared/hooks/useNotify";

export function useTemplatesPanelController() {
  const { t } = useTranslation("customFields");
  const query = useCustomFieldTemplatesQuery();
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState<CustomFieldTemplate | null>(null);
  const open = (id: string | null) => navigate(templatePath(id));
  const [archiving, setArchiving] = useState<CustomFieldTemplate | null>(null);
  const archive = useArchiveCustomFieldTemplateMutation();
  const { showSuccess } = useNotify();
  const setArchived = (id: string, isArchived: boolean) =>
    archive.mutate(
      { id, isArchived },
      {
        onSuccess: () =>
          showSuccess(t(isArchived ? "archive.done" : "archive.restored")),
        onSettled: () => setArchiving(null),
      },
    );
  const all = query.data ?? [];
  // The archived ones last.
  const templates = [
    ...all.filter(({ isArchived }) => !isArchived),
    ...all.filter(({ isArchived }) => isArchived),
  ];
  const [search, setSearch] = useState("");
  const visible = searchTemplates(templates, search);
  return {
    t,
    query,
    deleting,
    setDeleting,
    open,
    archiving,
    setArchiving,
    archive,
    setArchived,
    templates,
    search,
    setSearch,
    visible,
  };
}
