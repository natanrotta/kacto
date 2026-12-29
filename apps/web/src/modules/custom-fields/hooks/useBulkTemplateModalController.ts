import { useState } from "react";
import { useBulkTemplateMutation } from "@/modules/custom-fields/application/mutations/useRecordCustomFieldsMutations";

import { useTranslation } from "react-i18next";

import { useCustomFieldTemplatesQuery } from "@/modules/custom-fields/application/queries/useCustomFieldTemplates";
import type { RecordKind } from "@/modules/custom-fields/domain/entities/CustomField";
import { searchTemplates } from "@/modules/custom-fields/utils/templateSearch";

export interface Props {
  kind: RecordKind;
  action: "link" | "unlink";
  ids: ReadonlySet<string>;
  onClose: () => void;
  onDone: (ids: string[]) => void;
}
export function useBulkTemplateModalController({
  kind,
  action,
  ids,
  onClose,
  onDone,
}: Props) {
  const { t } = useTranslation("customFields");
  const [search, setSearch] = useState("");
  const [chosen, choose] = useState<string>();
  const query = useCustomFieldTemplatesQuery({ isFresh: true });
  const active = (query.data ?? []).filter((item) => !item.isArchived);
  const offered = searchTemplates(active, search);
  const selected = offered.find((item) => item.id === chosen);
  const mutation = useBulkTemplateMutation(kind, action);
  const unlink = action === "unlink";
  return {
    kind,
    ids,
    onClose,
    onDone,
    t,
    search,
    setSearch,
    chosen,
    choose,
    query,
    active,
    offered,
    selected,
    mutation,
    unlink,
  };
}
