import type { RefObject } from "react";
import { Grid } from "@chakra-ui/react";
import { MAX_PIPELINE_NAME_LENGTH } from "@pingo/shared-types";
import { useTranslation } from "react-i18next";
import { usePipelineGroups } from "@/modules/pipeline";
import { FormField } from "@/shared/components/forms/FormField";
import { SelectField } from "@/shared/components/forms/SelectField";

interface PipelineFieldsProps {
  nameRef: RefObject<HTMLInputElement | null>;
  name: string;
  onNameChange: (name: string) => void;
  nameError?: string;
  /** None: the default group. */
  groupId: string | undefined;
  onGroupChange: (groupId: string) => void;
}

/** What the user decides about the pipeline of a model. */
export function PipelineFields({
  nameRef,
  name,
  onNameChange,
  nameError,
  groupId,
  onGroupChange,
}: PipelineFieldsProps) {
  const { t } = useTranslation("marketplace");
  const { data: groups = [] } = usePipelineGroups();
  const chosen = groupId ?? groups.find(({ isDefault }) => isDefault)?.id;
  return (
    <Grid templateColumns={{ base: "1fr", sm: "1fr 1fr" }} gap="4">
      <FormField
        ref={nameRef}
        label={t("pipeline.name")}
        value={name}
        onChange={onNameChange}
        error={nameError}
        maxLength={MAX_PIPELINE_NAME_LENGTH}
        autoComplete="off"
      />
      {chosen ? (
        <SelectField
          label={t("pipeline.group")}
          value={chosen}
          onChange={onGroupChange}
          options={groups.map(({ id, emoji, name: label }) => ({
            value: id,
            label: `${emoji} ${label}`,
          }))}
          data-cy="marketplace-pipeline-group"
        />
      ) : null}
    </Grid>
  );
}
