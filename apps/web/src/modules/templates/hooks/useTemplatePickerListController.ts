import { useMemo, useState } from "react";

import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";

import { useDebounce } from "@/shared/hooks/useDebounce";
import { useTemplatesQuery } from "@/modules/templates/application/queries/useTemplates";
import { searchTemplates } from "@/modules/templates/utils/filterTemplates";

import type { MessageTemplate } from "@/modules/templates/domain/entities/Template";

export interface TemplatePickerListProps {
  deviceId: string;
  onSelect: (template: MessageTemplate) => void;
}
export function useTemplatePickerListController({
  deviceId,
  onSelect,
}: TemplatePickerListProps) {
  const { t } = useTranslation("templates");
  const { t: tc } = useTranslation("common");
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebounce(search, 300);
  const {
    data,
    isLoading,
    isError,
    refetch,

    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
  } = useTemplatesQuery(deviceId, true, debouncedSearch.trim());

  const sendable = useMemo(
    () => (data?.templates ?? []).filter(({ canSend }) => canSend),
    [data],
  );
  const found = useMemo(
    () => searchTemplates(sendable, debouncedSearch),
    [sendable, debouncedSearch],
  );
  return {
    deviceId,
    onSelect,
    t,
    tc,
    navigate,
    data,
    isLoading,
    isError,
    refetch,
    debouncedSearch,
    hasNextPage,
    fetchNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    search,
    setSearch,
    sendable,
    found,
  };
}
