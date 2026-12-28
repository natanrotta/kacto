import { useRef, useState } from "react";

import { useTranslation } from "react-i18next";
import { KNOWLEDGE_FORMATS, KNOWLEDGE_MAX_BYTES } from "@pingo/shared-types";

export const extensions = Object.keys(KNOWLEDGE_FORMATS).map(
  (format) => "." + format,
);

export interface UploadProps {
  replacing?: string;
  busy: boolean;
  onClose: () => void;
  onUpload: (file: File) => void;
}
export function useKnowledgeUploadModalController({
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
  return {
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
  };
}
