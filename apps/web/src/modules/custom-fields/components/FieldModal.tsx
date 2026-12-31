import { Box, Icon, Stack, Text } from "@chakra-ui/react";

import {
  CUSTOM_FIELD_TYPES,
  MAX_CUSTOM_FIELD_LABEL_LENGTH,
} from "@kacto/shared-types";
import { CustomFieldInput } from "@/modules/custom-fields/components/CustomFieldInput";
import { FieldOptionsEditor } from "@/modules/custom-fields/components/FieldOptionsEditor";
import { SwitchRow } from "@/design-system/forms/SwitchRow";
import { FIELD_TYPE_ICONS } from "@/modules/custom-fields/utils/fieldTypes";
import { hasOptions } from "@/modules/custom-fields/utils/fieldValue";
import {
  changeType,
  fieldOfDraft,
  hasErrors,
} from "@/modules/custom-fields/utils/templateDraft";
import { FormField } from "@/design-system/forms/FormField";
import { FiPlus } from "@/design-system/foundations/icons";
import { AppModal } from "@/design-system/overlays/AppModal";
import { Notice } from "@/design-system/feedback/Notice";
import { SegmentedControl } from "@/design-system/forms/SegmentedControl";
import { useFieldModalController } from "@/modules/custom-fields/hooks/useFieldModalController";
import type { FieldModalProps } from "@/modules/custom-fields/hooks/useFieldModalController";

/** A field of a template, new or not: its name, its type, the options of a
 *  select, what it starts with and whether it is required. */
export function FieldModal(props: FieldModalProps) {
  const {
    initial,
    remaining,
    isOpen,
    onClose,
    onSubmit,
    t,
    field,
    setField,
    setChecked,
    newOption,
    setNewOption,
    complete,
    errors,
    errorText,
    isAnswered,
    isRetyped,
  } = useFieldModalController(props);

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title={t(initial ? "field.edit" : "field.add")}
      size="md"
      maxW="min(40rem, calc(100vw - 24px))"
      scrollBehavior="inside"
      submitOnEnter
      // Nothing typed is lost to a click outside.
      isDismissible={false}
      primaryActionLabel={t(initial ? "field.save" : "field.submit")}
      primaryActionIcon={initial ? undefined : <FiPlus aria-hidden />}
      isPrimaryDisabled={!field.label.trim()}
      onPrimaryAction={() =>
        hasErrors(errors)
          ? setChecked(true)
          : onSubmit({ ...complete, label: field.label.trim() })
      }
      footerLeft={
        initial ? undefined : (
          <Text fontSize="xs" hideBelow="md" color="text.muted">
            {t("field.remaining", { count: remaining })}
          </Text>
        )
      }
    >
      <Stack gap="3">
        {isAnswered && !isRetyped ? (
          <Notice tone="info">
            {t("field.answers", { count: field.answerCount })}
          </Notice>
        ) : null}
        <FormField
          label={t("field.label")}
          placeholder={t("field.labelPlaceholder")}
          value={field.label}
          onChange={(label) => setField({ ...field, label })}
          error={errorText(errors.label)}
          maxLength={MAX_CUSTOM_FIELD_LABEL_LENGTH}
          autoComplete="off"
        />
        <Stack
          gap="1.5"
          css={{
            "& [role=radiogroup]": {
              gridTemplateColumns:
                "repeat(auto-fit, minmax(min(100%, min(150px, 40vw)), 1fr))",
            },
            "& [role=radio]": {
              whiteSpace: "normal",
              textAlign: "start",
              height: "auto",
              minH: "8",
              py: "1",
            },
          }}
        >
          <Box
            display="flex"
            alignItems="center"
            justifyContent="space-between"
            gap="2"
          >
            <Text textStyle="label" fontSize="sm">
              {t("field.type")}
            </Text>
            <Text color="text.muted" fontSize="xs" aria-live="polite">
              {t(`examples.${field.type}`)}
            </Text>
          </Box>
          <SegmentedControl
            variant="grid"
            ariaLabel={t("field.type")}
            value={field.type}
            onChange={(type) => {
              if (type === field.type) return;
              if (!hasOptions(type)) setNewOption("");
              setField(changeType(field, type));
              setChecked(false);
            }}
            options={CUSTOM_FIELD_TYPES.map((type) => {
              const TypeIcon = FIELD_TYPE_ICONS[type];
              return {
                value: type,
                label: t(`types.${type}`),
                icon: (
                  <Icon boxSize="4">
                    <TypeIcon />
                  </Icon>
                ),
              };
            })}
          />
          {isRetyped ? (
            <Notice>
              {isAnswered
                ? t("field.retypeAnswered", { count: field.answerCount })
                : t("field.retype")}
            </Notice>
          ) : null}
        </Stack>
        {hasOptions(field.type) ? (
          <FieldOptionsEditor
            field={field}
            onChange={setField}
            newOption={newOption}
            onNewOptionChange={setNewOption}
            error={errorText(errors.options)}
          />
        ) : null}
        <Stack gap="1.5">
          <CustomFieldInput
            // Another type is another input, with nothing of the last one.
            key={field.type}
            field={fieldOfDraft(field)}
            label={t("field.defaultValue")}
            value={field.defaultValue}
            onChange={(defaultValue) => setField({ ...field, defaultValue })}
            error={errorText(errors.value)}
          />
          <Text fontSize="xs" color="text.muted">
            {t("field.defaultHint")}
          </Text>
        </Stack>
        <Box borderWidth="1px" borderColor="border.subtle" borderRadius="xl">
          <SwitchRow
            label={t("field.required")}
            hint={t("field.requiredHint")}
            checked={field.isRequired}
            onChange={(isRequired) => setField({ ...field, isRequired })}
          />
        </Box>
      </Stack>
    </AppModal>
  );
}
