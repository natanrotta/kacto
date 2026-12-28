import type { RefObject } from "react";
import {
  MAX_CUSTOM_TEMPLATE_NAME_LENGTH,
  MAX_CUSTOM_TEMPLATES_PER_RECORD,
} from "@pingo/shared-types";
import { useTranslation } from "react-i18next";
import { FormField } from "@/shared/components/forms/FormField";
import { SwitchRow } from "@/shared/components/forms/SwitchRow";

interface FieldModelFieldsProps {
  nameRef: RefObject<HTMLInputElement | null>;
  name: string;
  onNameChange: (name: string) => void;
  nameError?: string;
  record: "contact" | "deal";
  /** How many more models link themselves to every new record of the kind. */
  room: number;
  isAutoLinked: boolean;
  onAutoLinkChange: (isAutoLinked: boolean) => void;
}

/** What the user decides about a model of custom fields. */
export function FieldModelFields({
  nameRef,
  name,
  onNameChange,
  nameError,
  record,
  room,
  isAutoLinked,
  onAutoLinkChange,
}: FieldModelFieldsProps) {
  const { t } = useTranslation("marketplace");
  return (
    <>
      <FormField
        ref={nameRef}
        label={t("fields.name")}
        value={name}
        onChange={onNameChange}
        error={nameError}
        maxLength={MAX_CUSTOM_TEMPLATE_NAME_LENGTH}
        autoComplete="off"
      />
      <SwitchRow
        variant="card"
        label={t(`fields.autoLink.${record}`)}
        hint={t("fields.autoLink.hint", {
          count: room,
          limit: MAX_CUSTOM_TEMPLATES_PER_RECORD,
        })}
        checked={isAutoLinked}
        onChange={onAutoLinkChange}
        isDisabled={room === 0}
        dataCy="marketplace-auto-link"
      />
    </>
  );
}
