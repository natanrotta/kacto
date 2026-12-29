import { useCallback, useRef, useState } from "react";

import { useTranslation } from "react-i18next";

import { useNotify } from "@/shared/hooks/useNotify";
import { downloadBlob } from "@/shared/utils/file/download";
import {
  CONTACT_IMPORT_MAX_BYTES,
  CONTACT_IMPORT_MAX_ROWS,
  type ContactImportPreview,
} from "@/modules/contacts/domain/entities/ContactImport";
import { useUploadContactImportMutation } from "@/modules/contacts/application/mutations/useContactImportsMutations";
import { contactImportTemplate } from "@/modules/contacts/utils/contactImport";

export interface ContactImportUploadStepProps {
  onUploaded: (preview: ContactImportPreview) => void;
}
export function useContactImportUploadStepController({
  onUploaded,
}: ContactImportUploadStepProps) {
  const { t, i18n } = useTranslation("contacts");
  const { showError } = useNotify();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isDragOver, setDragOver] = useState(false);
  const [ratio, setRatio] = useState<number | null>(null);
  const upload = useUploadContactImportMutation();

  const handleFile = useCallback(
    async (file: File) => {
      if (!file.name.toLowerCase().endsWith(".csv")) {
        showError(undefined, t("import.upload.errors.invalidExtension"));
        return;
      }
      if (file.size > CONTACT_IMPORT_MAX_BYTES) {
        showError(undefined, t("import.upload.errors.tooLarge"));
        return;
      }
      try {
        setRatio(0);
        const preview = await upload.mutateAsync({
          file,
          onProgress: setRatio,
        });
        onUploaded(preview);
      } catch (error) {
        showError(error, t("import.upload.errors.uploadFailed"));
      } finally {
        setRatio(null);
      }
    },
    [onUploaded, showError, t, upload],
  );

  const downloadTemplate = () =>
    downloadBlob(
      t("import.upload.templateFile"),
      new Blob(
        [contactImportTemplate((field) => t(`import.fields.${field}`))],
        { type: "text/csv;charset=utf-8" },
      ),
    );

  const isParsing = upload.isPending && ratio !== null && ratio >= 1;
  const limit = CONTACT_IMPORT_MAX_ROWS.toLocaleString(i18n.language);
  return {
    t,
    inputRef,
    isDragOver,
    setDragOver,
    ratio,
    upload,
    handleFile,
    downloadTemplate,
    isParsing,
    limit,
  };
}
