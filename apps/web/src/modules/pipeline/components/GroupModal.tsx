import { chakra, Flex, Stack, Text } from "@chakra-ui/react";

import { MAX_PIPELINE_NAME_LENGTH } from "@kacto/shared-types";
import { TagColorPicker, TagDot } from "@/modules/contacts";

import { EmojiGrid } from "@/design-system/media/EmojiGrid";

import { FormField } from "@/design-system/forms/FormField";
import { FiCheck, FiPlus, FiX } from "@/design-system/foundations/icons";
import { AppModal } from "@/design-system/overlays/AppModal";

import { useGroupModalController } from "@/modules/pipeline/hooks/useGroupModalController";
import type { GroupModalProps } from "@/modules/pipeline/hooks/useGroupModalController";

const FORM_ID = "pipeline-group-form";

/** A group of origins: a name, a palette color and an emoji, with a
 *  preview of how the selector shows it. A taken name is said beside the
 *  field. */
export function GroupModal(props: GroupModalProps) {
  const {
    isOpen,
    onClose,
    group,
    t,
    name,
    setName,
    color,
    setColor,
    emoji,
    setEmoji,
    error,
    setError,
    create,
    update,
    trimmed,
    handleSubmit,
  } = useGroupModalController(props);

  return (
    <AppModal
      isOpen={isOpen}
      onClose={onClose}
      title={t(group ? "groupModal.editTitle" : "groupModal.createTitle")}
      description={t("groupModal.description")}
      size="sm"
      primaryActionLabel={t(group ? "groupModal.save" : "groupModal.create")}
      primaryActionIcon={
        group ? <FiCheck aria-hidden /> : <FiPlus aria-hidden />
      }
      primaryActionFormId={FORM_ID}
      isPrimaryDisabled={!trimmed}
      isPrimaryLoading={create.isPending || update.isPending}
      cancelActionIcon={<FiX aria-hidden />}
      footerLeft={
        <Flex align="center" gap="2" minW={0} data-cy="pipeline-group-preview">
          <Text textStyle="overline" color="text.muted">
            {t("groupModal.preview")}
          </Text>
          <Text as="span" aria-hidden>
            {emoji}
          </Text>
          <TagDot color={color} />
          <Text as="span" fontSize="sm" fontWeight="medium" truncate>
            {trimmed || t("groupModal.previewEmpty")}
          </Text>
        </Flex>
      }
    >
      <chakra.form
        id={FORM_ID}
        onSubmit={handleSubmit}
        noValidate
        data-cy="pipeline-group-form"
      >
        <Stack gap="4">
          <FormField
            label={t("groupModal.name")}
            placeholder={t("groupModal.namePlaceholder")}
            value={name}
            onChange={(value) => {
              setName(value);
              setError(null);
            }}
            error={error ?? undefined}
            maxLength={MAX_PIPELINE_NAME_LENGTH}
            autoComplete="off"
            autoFocus
          />
          <Stack gap="2">
            <Text textStyle="label" fontSize="sm">
              {t("groupModal.color")}
            </Text>
            <TagColorPicker value={color} onChange={setColor} />
          </Stack>
          <Stack gap="2">
            <Text textStyle="label" fontSize="sm">
              {t("groupModal.emoji")}
            </Text>
            <EmojiGrid
              label={t("groupModal.emoji")}
              moreLabel={t("groupModal.moreEmojis")}
              dataCy="pipeline-emoji"
              value={emoji}
              onChange={setEmoji}
            />
          </Stack>
        </Stack>
      </chakra.form>
    </AppModal>
  );
}
