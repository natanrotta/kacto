import { chakra, Flex, Text } from "@chakra-ui/react";

import { TagChip } from "@/modules/contacts/components/tags/TagChip";
import { TagCreateFields } from "./TagCreateFields";

import { FiPlus, FiX } from "@/design-system/foundations/icons";
import { AppModal } from "@/design-system/overlays/AppModal";

import { useTagCreateModalController } from "@/modules/contacts/hooks/useTagCreateModalController";
import type { TagCreateModalProps } from "@/modules/contacts/hooks/useTagCreateModalController";

const FORM_ID = "tag-create-form";

/** A new tag: a short name and a palette color, with a preview of
 *  the chip it makes. A taken name is said beside the field. */
export function TagCreateModal(props: TagCreateModalProps) {
  const form = useTagCreateModalController(props);
  const { isOpen, onClose, t, color, createTag, name, handleSubmit } = form;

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
        <TagCreateFields form={form} autoFocus />
      </chakra.form>
    </AppModal>
  );
}
