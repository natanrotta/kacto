import { useId } from "react";
import { chakra, Stack, Text } from "@chakra-ui/react";
import { FormField } from "@/design-system/forms/FormField";
import { MAX_TAG_LABEL } from "@/modules/contacts/utils/contactTags";
import type { useTagCreateBandController } from "@/modules/contacts/hooks/useTagCreateBandController";
import { TagColorPicker } from "./TagColorPicker";

/** Both the standalone dialog and the tag list use the same name and palette. */
export function TagCreateFields({
  form,
  placeholder,
  autoFocus = false,
}: {
  form: Pick<
    ReturnType<typeof useTagCreateBandController>,
    | "t"
    | "label"
    | "setLabel"
    | "color"
    | "setColor"
    | "error"
    | "setError"
    | "createTag"
  >;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const { t, label, setLabel, color, setColor, error, setError, createTag } =
    form;
  const countId = useId();
  return (
    <Stack gap="4">
      <FormField
        label={t("tagCreate.name")}
        placeholder={placeholder ?? t("tagCreate.namePlaceholder")}
        value={label}
        onChange={(value) => {
          setLabel(value);
          setError(null);
        }}
        error={error ?? undefined}
        maxLength={MAX_TAG_LABEL}
        autoComplete="off"
        autoFocus={autoFocus}
        disabled={createTag.isPending}
        endElement={
          <span aria-hidden>{`${label.length}/${MAX_TAG_LABEL}`}</span>
        }
        aria-describedby={countId}
      />
      <chakra.span id={countId} srOnly>
        {t("tagCreate.count", { count: label.length, max: MAX_TAG_LABEL })}
      </chakra.span>
      <Stack gap="2">
        <Text textStyle="label" fontSize="sm">
          {t("tagCreate.color")}
        </Text>
        <TagColorPicker value={color} onChange={setColor} />
      </Stack>
    </Stack>
  );
}
