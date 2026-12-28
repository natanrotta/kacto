import { useState } from "react";

import { useTranslation } from "react-i18next";

import { useCustomFieldTemplateQuery } from "@/modules/custom-fields/application/queries/useCustomFieldTemplates";
import type { CustomFieldTemplateDetail } from "@/modules/custom-fields/domain/entities/CustomField";

export function useSavedTemplateController({
  id,
  onSaved,
}: {
  id: string;
  onSaved: () => void;
}) {
  const { t } = useTranslation("customFields");
  const query = useCustomFieldTemplateQuery(id);
  // Read once: what comes later does not undo what is being typed.
  const [read, setRead] = useState<CustomFieldTemplateDetail | null>(null);
  if (!read && query.data && !query.isFetching) setRead(query.data);
  return { id, onSaved, t, query, read };
}
