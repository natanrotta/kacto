import { chakra, Flex, Stack, Text } from "@chakra-ui/react";

import { TagChip } from "@/modules/contacts/components/tags/TagChip";
import { TagColorPicker } from "@/modules/contacts/components/tags/TagColorPicker";

import { MAX_TAG_LABEL } from "@/modules/contacts/utils/contactTags";

import { FormField } from "@/design-system/forms/FormField";
import { FiPlus, FiX } from "@/design-system/foundations/icons";
import { AppModal } from "@/design-system/overlays/AppModal";

import { useTagCreateModalController } from "@/modules/contacts/hooks/useTagCreateModalController";
import type { TagCreateModalProps } from "@/modules/contacts/hooks/useTagCreateModalController";

const FORM_ID = "tag-create-form";

/** A new tag: a short name and a palette color, with a preview of
 *  the chip it makes. A taken name is said beside the field. */
export function TagCreateModal(props: TagCreateModalProps) {
  const {
    isOpen,
    onClose,
    t,
    label,
    setLabel,
    color,
    setColor,
    error,
    setError,
    createTag,
    name,
    handleSubmit,
  } = useTagCreateModalController(props);

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title={t("tagCreate.title")}
      description={t("tagCreate.description")}
      size="sm"
      primaryActionLabel={t("tagCreate.create")}
      primaryActionIcon={<FiPlus aria-hidden />}
      primaryActionFormId={FORM_ID}
      isPrimaryDisabled={!name}
      isPrimaryLoading={createTag.isPending}
      cancelActionIcon={<FiX aria-hidden />}
      footerLeft={
        <Flex align="center" gap="2" minW={0} data-cy="tag-create-preview">
          <Text textStyle="overline" color="text.muted">
            {t("tagCreate.preview")}
          </Text>
          <TagChip color={color} label={name || t("tagCreate.previewEmpty")} />
        </Flex>
      }
    >
      <chakra.form
        id={FORM_ID}
        onSubmit={handleSubmit}
        noValidate
        data-cy="tag-create-form"
      >
        <Stack gap="4">
          <FormField
            label={t("tagCreate.name")}
            placeholder={t("tagCreate.namePlaceholder")}
            value={label}
            onChange={(value) => {
              setLabel(value);
              setError(null);
            }}
            error={error ?? undefined}
            maxLength={MAX_TAG_LABEL}
            autoComplete="off"
            autoFocus
            endElement={
              <span aria-hidden>{`${label.length}/${MAX_TAG_LABEL}`}</span>
            }
            aria-describedby="tag-create-count"
          />
          <chakra.span id="tag-create-count" srOnly>
            {t("tagCreate.count", { count: label.length, max: MAX_TAG_LABEL })}
          </chakra.span>
          <Stack gap="2">
            <Text textStyle="label" fontSize="sm">
              {t("tagCreate.color")}
            </Text>
            <TagColorPicker value={color} onChange={setColor} />
          </Stack>
        </Stack>
      </chakra.form>
    </AppModal>
  );
}
