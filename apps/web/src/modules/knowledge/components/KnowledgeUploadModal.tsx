import { Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { KNOWLEDGE_FORMATS, KNOWLEDGE_MAX_BYTES } from "@kacto/shared-types";
import { FileSelectionModal } from "@/design-system/overlays/FileSelectionModal";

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
  return (
    <FileSelectionModal
      title={t(replacing ? "replaceFile" : "upload")}
      description={
        replacing ? t("replaceHint", { name: replacing }) : undefined
      }
      confirmLabel={t(replacing ? "replace" : "send")}
      busy={busy}
      onClose={onClose}
      onConfirm={onUpload}
      accept={extensions.join(",")}
      dataCy="knowledge-dropzone"
      validate={(file) => {
        if (!file.size) return t("emptyFile");
        if (file.size > KNOWLEDGE_MAX_BYTES) return t("tooLarge");
        if (!extensions.some((ext) => file.name.toLowerCase().endsWith(ext)))
          return t("invalidFormat");
      }}
      rules={
        <Text fontSize="sm" color="text.muted">
          {t("formats")}
        </Text>
      }
    />
  );
}
