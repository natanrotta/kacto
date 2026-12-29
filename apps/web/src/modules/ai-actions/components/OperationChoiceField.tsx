import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { OperationChoice, OperationOption } from "@pingo/shared-types";
import { useDebounce } from "@/shared/hooks/useDebounce";
import { SearchSelect } from "@/design-system/forms/SearchSelect";
import { useOperationChoices } from "../application/queries/useOperation";

interface Props {
  field: OperationOption;
  value: string;
  label: string;
  placeholder: string;
  options: OperationChoice[];
  onChange: (value: string) => void;
  pipelineId?: string | undefined;
  excludeId?: string | undefined;
  remember: (key: string, item: OperationChoice) => void;
}
export function OperationChoiceField({
  field,
  value,
  label,
  placeholder,
  options,
  onChange,
  pipelineId,
  excludeId,
  remember,
}: Props) {
  const { t } = useTranslation("aiActions");
  const [open, setOpen] = useState(false);
  const [term, setTerm] = useState("");
  const search = useDebounce(term.trim(), 250);
  const page = useOperationChoices(
    {
      field,
      search,
      ...(pipelineId && { pipelineId }),
      ...(excludeId && { excludeId }),
    },
    open,
  );
  const choices = page.data?.pages.flatMap((p) => p.items) ?? [];
  const chosen = options.find((o) => o.id === value);
  return (
    <SearchSelect<OperationChoice>
      data-cy={`operation-choice-${field}`}
      label={label}
      value={chosen?.name ?? (value || null)}
      placeholder={placeholder}
      searchPlaceholder={t("op.search")}
      emptyText={t("op.noResults")}
      search={term}
      onSearchChange={setTerm}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setTerm("");
      }}
      items={search ? choices : [{ id: "", name: placeholder }, ...choices]}
      getKey={(choice) => choice.id || "empty"}
      renderItem={(choice) => choice.name}
      isSelected={(choice) => choice.id === value}
      onSelect={(choice) => {
        if (choice.id) remember(field, choice);
        onChange(choice.id);
      }}
      isLoading={page.isLoading}
      isLoadingMore={page.isFetchingNextPage}
      hasMore={page.hasNextPage}
      loadFailed={page.isError}
      onLoadMore={() =>
        void (page.isError && !page.data
          ? page.refetch()
          : page.fetchNextPage())
      }
    />
  );
}
