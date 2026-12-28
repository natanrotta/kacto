import { useState } from "react";

import { useTranslation } from "react-i18next";
import { useCustomFieldTemplateQuery } from "@/modules/custom-fields/application/queries/useCustomFieldTemplates";
import { useDeleteCustomFieldTemplateMutation } from "@/modules/custom-fields/application/mutations/useCustomFieldTemplatesMutations";
import type { CustomFieldTemplate } from "@/modules/custom-fields/domain/entities/CustomField";

import { useNotify } from "@/shared/hooks/useNotify";

export function useDeleteTemplateDialogController({
  template,
  onClose,
}: {
  template: CustomFieldTemplate | null;
  onClose: () => void;
}) {
  const { t } = useTranslation("customFields");
  const { showSuccess } = useNotify();
  const { data, isError, isFetching, refetch } = useCustomFieldTemplateQuery(
    template?.id ?? null,
  );
  const remove = useDeleteCustomFieldTemplateMutation();
  // Kept while the dialog fades out, when there is no template anymore.
  const [shown, setShown] = useState({ name: "", detail: data });
  if (template && (shown.name !== template.name || shown.detail !== data))
    setShown({ name: template.name, detail: data });
  const { name, detail } = shown;
  const shared = {
    isOpen: template !== null,
    onClose,
    title: t("delete.title", { name }),
  };
  return {
    template,
    onClose,
    t,
    showSuccess,
    data,
    isError,
    isFetching,
    refetch,
    remove,
    name,
    detail,
    shared,
  };
}
