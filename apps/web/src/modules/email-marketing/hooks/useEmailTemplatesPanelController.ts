import { useRetryBlocked } from "@/shared/hooks/useRetryBlocked";
import { retryDeadline } from "@/core/errors/AppError";
import { useMemo, useState } from "react";

import { useTranslation } from "react-i18next";

import type { EmailTemplate } from "@/modules/email-marketing/domain/entities/EmailMarketing";
import { searchTemplates } from "@/modules/email-marketing/utils/templateForm";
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
  const listQuery = useEmailTemplatesQuery();
  const retryBlocked = useRetryBlocked(retryDeadline(listQuery));
  const { data: templates, isPending, isError, refetch } = listQuery;
  const shown = useMemo(
    () => searchTemplates(templates ?? [], search),
    [templates, search],
  );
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
    shown,
  };
}
