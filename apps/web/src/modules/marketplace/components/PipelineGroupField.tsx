import { Skeleton, Text } from "@chakra-ui/react";
import { MAX_PIPELINE_NAME_LENGTH } from "@kacto/shared-types";
import { SearchSelect } from "@/design-system/forms/SearchSelect";
import { RetryNotice } from "@/design-system/feedback/RetryNotice";
import type { PipelineGroupFieldProps } from "@/modules/marketplace/hooks/usePipelineGroupFieldController";

export function PipelineGroupField({
  t,
  query,
  chosen,
  label,
  items,
  search,
  setSearch,
  onChange,
  onCreate,
  hasLabel,
  isCreating,
}: PipelineGroupFieldProps) {
  if (query.isPending) return <Skeleton h="14" />;
  if (query.isError)
    return (
      <RetryNotice
        title={t("pipeline.groupError")}
        description={t("loadError.description")}
        retryLabel={t("loadError.retry")}
        onRetry={() => void query.refetch()}
      />
    );
  return (
    <SearchSelect
      label={t("pipeline.group")}
      placeholder={t("pipeline.defaultGroup")}
      searchPlaceholder={t("pipeline.searchGroup")}
      value={
        label ? (
          <Text fontSize="sm" truncate>
            {label}
          </Text>
        ) : null
      }
      search={search}
      onSearchChange={setSearch}
      items={items}
      getKey={(item) => item.id}
      renderItem={(item) => (
        <Text fontSize="sm" truncate>
          {item.label}
        </Text>
      )}
      isSelected={(item) => item.id === chosen}
      onSelect={(item) => onChange(item.id)}
      createLabel={t("pipeline:groupModal.create")}
      onCreate={onCreate}
      isCreating={isCreating}
      hasLabel={hasLabel}
      maxLength={MAX_PIPELINE_NAME_LENGTH}
      emptyText={t("pipeline:switcher.noResults")}
      data-cy="marketplace-pipeline-group"
    />
  );
}
