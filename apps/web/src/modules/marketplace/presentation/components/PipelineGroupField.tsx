import { useTranslation } from "react-i18next";
import { usePipelineGroups } from "@/modules/pipeline";
import { SelectField } from "@/shared/components/forms/SelectField";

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
  const { data: groups = [] } = usePipelineGroups();
  const chosen = value ?? groups.find(({ isDefault }) => isDefault)?.id;
  return chosen ? (
    <SelectField
      label={t("pipeline.group")}
      value={chosen}
      onChange={onChange}
      options={groups.map(({ id, emoji, name }) => ({
        value: id,
        label: `${emoji} ${name}`,
      }))}
      data-cy="marketplace-pipeline-group"
    />
  ) : null;
}
