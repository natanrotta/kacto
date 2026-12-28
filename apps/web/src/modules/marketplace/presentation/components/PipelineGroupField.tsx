import { useTranslation } from "react-i18next";
import { Skeleton } from "@chakra-ui/react";
import { usePipelineGroups } from "@/modules/pipeline";
import { SelectField } from "@/shared/components/forms/SelectField";
import { RetryNotice } from "@/shared/components/ui/RetryNotice";

interface PipelineGroupFieldProps {
  /** None: the default group. */
  value: string | undefined;
  onChange: (groupId: string) => void;
}

/** Where the pipelines of a model go. An account with no group yet gets the
 *  default one when the model is applied. */
export function PipelineGroupField({
  value,
  onChange,
}: PipelineGroupFieldProps) {
  const { t } = useTranslation("marketplace");
  const query = usePipelineGroups();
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
  const groups = query.data;
  const chosen = value ?? groups.find(({ isDefault }) => isDefault)?.id ?? "";
  const options = groups.map(({ id, emoji, name }) => ({
    value: id,
    label: `${emoji} ${name}`,
  }));
  if (!groups.some(({ isDefault }) => isDefault))
    options.unshift({ value: "", label: t("pipeline.defaultGroup") });
  return (
    <SelectField
      label={t("pipeline.group")}
      value={chosen}
      onChange={onChange}
      options={options}
      data-cy="marketplace-pipeline-group"
    />
  );
}
