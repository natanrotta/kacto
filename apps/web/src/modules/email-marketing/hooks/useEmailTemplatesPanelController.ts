import { useRetryBlocked } from "@/shared/hooks/useRetryBlocked";
import { retryDeadline } from "@/core/errors/AppError";
import { useState } from "react";

import { useTranslation } from "react-i18next";

import type { EmailTemplateSummaryDTO as EmailTemplate } from "@kacto/shared-types";
import { useEmailTemplatesQuery } from "@/modules/email-marketing/application/queries/useEmailTemplates";

export interface EmailTemplatesPanelProps {
  onOpen: (template: EmailTemplate) => void;
  onNew: () => void;
}
export function useEmailTemplatesPanelController({
  onOpen,
  onNew,
}: EmailTemplatesPanelProps) {
  const { t } = useTranslation("emailMarketing");
  const [search, setSearch] = useState("");
  const listQuery = useEmailTemplatesQuery(search, { retainRows: true });
  const retryBlocked = useRetryBlocked(retryDeadline(listQuery));
  const { data: templates, isPending, isError, refetch } = listQuery;
  return {
    onOpen,
    onNew,
    t,
    search,
    setSearch,
    listQuery,
    retryBlocked,
    templates,
    isPending,
    isError,
    refetch,
  };
}
