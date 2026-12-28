import { useRef, useState } from "react";
import { chakra, Flex, Icon, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { KNOWLEDGE_FORMATS, KNOWLEDGE_MAX_BYTES } from "@pingo/shared-types";
import { FiFileText, FiUploadCloud } from "@/shared/components/icons";
import { AppModal } from "@/shared/components/ui/AppModal";
import { formatFileSize } from "@/shared/utils/fileType";

const extensions = Object.keys(KNOWLEDGE_FORMATS).map((format) => "." + format);

interface UploadProps {
  replacing?: string;
  busy: boolean;
  onClose: () => void;
  onUpload: (file: File) => void;
}

export function KnowledgeUploadModal({
  replacing,
  busy,
  onClose,
  onUpload,
}: UploadProps) {
  const { t } = useTranslation("settings", { keyPrefix: "knowledge" });
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [selected, setSelected] = useState<File>();
  const [error, setError] = useState("");

  function select(files: FileList | null) {
    if (busy || !files?.length) return;
    const file = files[0];
    const reason =
      files.length > 1
        ? t("oneFile")
        : !file.size
          ? t("emptyFile")
          : file.size > KNOWLEDGE_MAX_BYTES
            ? t("tooLarge")
            : !extensions.some((ext) => file.name.toLowerCase().endsWith(ext))
              ? t("invalidFormat")
              : "";
    setError(reason);
    setSelected(reason ? undefined : file);
  }

  return (
    <AppModal
      isOpen
      size="md"
      title={t(replacing ? "replaceFile" : "upload")}
      description={
        replacing ? t("replaceHint", { name: replacing }) : undefined
      }
      onClose={onClose}
      isLocked={busy}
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
