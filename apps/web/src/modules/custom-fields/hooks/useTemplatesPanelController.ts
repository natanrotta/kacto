import { useDebounce } from "@/shared/hooks/useDebounce";
import { useState } from "react";

import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { useTemplatePages } from "@/modules/custom-fields/application/queries/useCustomFieldTemplates";
import { useArchiveCustomFieldTemplateMutation } from "@/modules/custom-fields/application/mutations/useCustomFieldTemplatesMutations";
import type { CustomFieldTemplate } from "@/modules/custom-fields/domain/entities/CustomField";
import { templatePath } from "@/modules/custom-fields/utils/templatePath";

import type { TypeFilter } from "../utils/fieldTypes";
import { searchTemplates } from "@/modules/custom-fields/utils/templateSearch";

import { useNotify } from "@/shared/hooks/useNotify";

export function useTemplatesPanelController() {
  const { t } = useTranslation("customFields");
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<TypeFilter>("ALL");
  const fieldType = filter === "ALL" ? undefined : filter;
  const term = useDebounce(search.trim(), 250);
  const active = useTemplatePages("active", term, fieldType);
  const archived = useTemplatePages("archived", term, fieldType);
  const next = active.hasNextPage ? active : archived;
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
  const templates = [
    ...new Map(
      [
        ...(active.data ?? []),
        ...(active.hasNextPage ? [] : (archived.data ?? [])),
      ].map((t) => [t.id, t]),
    ).values(),
  ];
  // Also filter placeholder pages while the request is in flight and legacy array responses.
  const visible = searchTemplates(
    fieldType
      ? templates.filter((template) =>
          template.fields.some((field) => field.type === fieldType),
        )
      : templates,
    search,
  );

  return {
    t,
    active,
    archived,
    filtering: Boolean(search || term || fieldType),
    waitingForMatches:
      !visible.length &&
      (term !== search.trim() ||
        active.isPlaceholderData ||
        archived.isPlaceholderData),
    filter,
    setFilter,
    clearFilters: () => {
      setSearch("");
      setFilter("ALL");
    },
    next,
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
