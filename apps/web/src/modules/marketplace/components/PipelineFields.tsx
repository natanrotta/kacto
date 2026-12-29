import type { ReactNode, RefObject } from "react";
import { Grid } from "@chakra-ui/react";
import { MAX_PIPELINE_NAME_LENGTH } from "@pingo/shared-types";
import { useTranslation } from "react-i18next";
import { FormField } from "@/design-system/forms/FormField";

interface PipelineFieldsProps {
  nameRef: RefObject<HTMLInputElement | null>;
  name: string;
  onNameChange: (name: string) => void;
  nameError?: string;
  groupField: ReactNode;
}

/** What the user decides about the pipeline of a model. */
export function PipelineFields({
  nameRef,
  name,
  onNameChange,
  nameError,
  groupField,
}: PipelineFieldsProps) {
  const { t } = useTranslation("marketplace");
  return (
    <Grid
      templateColumns={{ base: "1fr", sm: "repeat(2, minmax(0, 1fr))" }}
      gap="4"
    >
      <FormField
        ref={nameRef}
        label={t("pipeline.name")}
        value={name}
        onChange={onNameChange}
        error={nameError}
        maxLength={MAX_PIPELINE_NAME_LENGTH}
        autoComplete="off"
      />
      {groupField}
    </Grid>
  );
}
