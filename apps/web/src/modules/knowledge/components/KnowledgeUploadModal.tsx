import { chakra, Flex, Icon, Stack, Text } from "@chakra-ui/react";

import { FiFileText, FiUploadCloud } from "@/design-system/foundations/icons";
import { AppModal } from "@/design-system/overlays/AppModal";
import { formatFileSize } from "@/shared/utils/file/fileType";
import { useKnowledgeUploadModalController } from "@/modules/knowledge/hooks/useKnowledgeUploadModalController";
import { extensions } from "@/modules/knowledge/hooks/useKnowledgeUploadModalController";
import type { UploadProps } from "@/modules/knowledge/hooks/useKnowledgeUploadModalController";

export function KnowledgeUploadModal(props: UploadProps) {
  const {
    replacing,
    busy,
    onClose,
    onUpload,
    t,
    input,
    dragging,
    setDragging,
    selected,
    error,
    select,
  } = useKnowledgeUploadModalController(props);

  return (
    <AppModal
      isOpen
      size="md"
      title={t(replacing ? "replaceFile" : "upload")}
      description={
        replacing ? t("replaceHint", { name: replacing }) : undefined
      }
      onClose={onClose}
      primaryActionLabel={t(replacing ? "replace" : "send")}
      isPrimaryDisabled={!selected || busy}
      isPrimaryLoading={busy}
      onPrimaryAction={() => {
        if (selected && !busy) onUpload(selected);
      }}
    >
      <Stack gap="4">
        <input
          ref={input}
          type="file"
          accept={extensions.join(",")}
          hidden
          onChange={(event) => {
            select(event.target.files);
            event.target.value = "";
          }}
        />
        <chakra.button
          type="button"
          data-cy="knowledge-dropzone"
          disabled={busy}
          onClick={() => input.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            select(event.dataTransfer.files);
          }}
          w="full"
          minH="176px"
          px="4"
          py="5"
          borderWidth="1px"
          borderStyle="dashed"
          borderRadius="xl"
          borderColor={dragging ? "border.focus" : "border.strong"}
          bg={dragging ? "bg.brand.subtle" : "bg.sunken"}
          _hover={{ bg: "bg.brand.subtle", borderColor: "border.brand" }}
          _focusVisible={{ outline: "2px solid", outlineColor: "border.focus" }}
          cursor="pointer"
          textAlign="center"
        >
          <Flex
            as="span"
            direction="column"
            align="center"
            gap="2"
            pointerEvents="none"
          >
            <Flex
              as="span"
              p="3"
              mb="1"
              rounded="xl"
              bg="bg.surface"
              boxShadow="shadow.card"
              color="text.brand"
            >
              <Icon as={selected ? FiFileText : FiUploadCloud} boxSize="6" />
            </Flex>
            <Text
              as="span"
              textStyle="title"
              maxW="full"
              overflowWrap="anywhere"
            >
              {selected ? selected.name : t("drop")}
            </Text>
            <Text as="span" fontSize="sm" color="text.muted">
              {selected ? formatFileSize(selected.size) : t("or")}{" "}
              <Text as="span" color="text.brand" fontWeight="medium">
                {t(selected ? "changeFile" : "selectFile")}
              </Text>
            </Text>
          </Flex>
        </chakra.button>
        {error && (
          <Text role="alert" color="status.error.fg" fontSize="sm">
            {error}
          </Text>
        )}
        <Stack gap="1">
          <Text textStyle="label" color="text.primary">
            {t("formatsTitle")}
          </Text>
          <Text fontSize="sm" color="text.muted">
            {t("formats")}
          </Text>
        </Stack>
      </Stack>
    </AppModal>
  );
}
