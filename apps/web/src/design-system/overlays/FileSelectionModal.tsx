import { useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { FieldError } from "@/design-system/forms/FieldError";
import { chakra, Flex, Icon, Stack, Text } from "@chakra-ui/react";

import { FiFileText, FiUploadCloud } from "@/design-system/foundations/icons";
import { AppModal } from "@/design-system/overlays/AppModal";
import { formatFileSize } from "@/shared/utils/file/fileType";

interface FileSelectionModalProps {
  title: string;
  description?: string;
  confirmLabel: string;
  busy?: boolean;
  accept: string;
  rules: ReactNode;
  dataCy: string;
  validate: (file: File) => string | undefined;
  onClose: () => void;
  onConfirm: (file: File) => void;
}

export function FileSelectionModal({
  title,
  description,
  confirmLabel,
  busy = false,
  accept,
  rules,
  dataCy,
  validate,
  onClose,
  onConfirm,
}: FileSelectionModalProps) {
  const { t } = useTranslation("common", { keyPrefix: "fileSelection" });
  const input = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [selected, setSelected] = useState<File>();
  const [error, setError] = useState<string>();
  function select(files: FileList | null) {
    if (busy || !files?.length) return;
    const file = files[0];
    const reason = files.length > 1 ? t("oneFile") : validate(file);
    setError(reason);
    setSelected(reason ? undefined : file);
  }
  return (
    <AppModal
      isOpen
      size="md"
      title={title}
      description={description}
      onClose={onClose}
      primaryActionLabel={confirmLabel}
      isPrimaryDisabled={!selected || busy}
      isPrimaryLoading={busy}
      onPrimaryAction={() => {
        if (selected && !busy) onConfirm(selected);
      }}
    >
      <Stack gap="4">
        <input
          ref={input}
          type="file"
          accept={accept}
          hidden
          onChange={(event) => {
            select(event.target.files);
            event.target.value = "";
          }}
        />
        <chakra.button
          type="button"
          data-cy={dataCy}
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

        {error && <FieldError>{error}</FieldError>}
        <Stack gap="1.5">
          <Text textStyle="label" color="text.primary">
            {t("formatsTitle")}
          </Text>
          {rules}
        </Stack>
      </Stack>
    </AppModal>
  );
}
