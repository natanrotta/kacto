import { useRetryBlocked } from "@/shared/hooks/useRetryBlocked";
import { retryDeadline } from "@/core/errors/AppError";

import { useState } from "react";

import { useTranslation } from "react-i18next";

import type { ContactImport } from "@/modules/contacts/domain/entities/ContactImport";
import { useContactImportHistoryInfiniteQuery } from "@/modules/contacts/application/queries/useContactImports";
import { useDeleteContactImportMutation } from "@/modules/contacts/application/mutations/useContactImportsMutations";

export interface ContactImportHistoryProps {
  onImportNew: () => void;
}
export function useContactImportHistoryController({
  onImportNew,
}: ContactImportHistoryProps) {
  const { t } = useTranslation("contacts");
  const {
    imports,
    isLoading,
    hasNextPage,
    isFetching,
    isFetchNextPageError,
    error,
    errorUpdatedAt,
    isError,
    refetch,
    fetchNextPage,
  } = useContactImportHistoryInfiniteQuery();
  const blocked = useRetryBlocked(retryDeadline({ error, errorUpdatedAt }));
  const remove = useDeleteContactImportMutation();
  const [target, setTarget] = useState<ContactImport | null>(null);
  return {
    onImportNew,
    t,
    imports,
    isLoading,
    hasNextPage,
    isFetching,
    isFetchNextPageError,
    error,
    errorUpdatedAt,
    isError,
    refetch,
    fetchNextPage,
    blocked,
    remove,
    target,
    setTarget,
  };
}
