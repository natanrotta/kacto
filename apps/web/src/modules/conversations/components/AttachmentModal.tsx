import { useLayoutEffect, useRef, useState } from "react";
import { FieldError } from "@/design-system/forms/FieldError";
import { Flex, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { isVoiceOgg, MEDIA_KINDS, type DeviceType } from "@kacto/shared-types";
import { FileSelectionModal } from "@/design-system/overlays/FileSelectionModal";
import {
  acceptOfChannel,
  fileLimitsOf,
  checkChannelFile,
  formatLimit,
  sendTypeOfFile,
} from "@/modules/messaging";

export function AttachmentModal({
  channel,
  onClose,
  onAttach,
}: {
  channel: DeviceType;
  onClose: () => void;
  onAttach: (file: File) => void;
}) {
  const { t } = useTranslation("sandbox");
  const { t: chat } = useTranslation("conversations");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const checking = useRef(false);
  useLayoutEffect(
    () => () => {
      checking.current = false;
    },
    [],
  );
  async function confirm(file: File) {
    if (checking.current) return;
    const checked = checkChannelFile(file, "audio", channel);
    if (checked.problem || checked.mimeType !== "audio/ogg")
      return onAttach(file);
    checking.current = true;
    setBusy(true);
    try {
      const head = new Uint8Array(await file.slice(0, 47).arrayBuffer());
      if (!checking.current) return;
      if (isVoiceOgg(head)) onAttach(file);
      else setError(chat("voice.ogg"));
    } catch {
      if (checking.current) setError(t("file.errors.failed"));
    } finally {
      if (checking.current) setBusy(false);
      checking.current = false;
    }
  }
  return (
    <FileSelectionModal
      title={chat("composer.attachmentTitle")}
      confirmLabel={chat("composer.attach")}
      dataCy="composer-dropzone"
      onClose={onClose}
      busy={busy}
      onConfirm={confirm}
      accept={acceptOfChannel(channel)}
      validate={(file) => {
        setError(undefined);
        const kind = sendTypeOfFile(file, channel);
        if (!kind) return t("file.errors.type");
        const checked = checkChannelFile(file, kind, channel);
        if (checked.problem)
          return t(`file.errors.${checked.problem}`, {
            max:
              checked.problem === "size" ? formatLimit(checked.maxBytes) : "",
          });
      }}
      rules={
        <>
          {error && <FieldError>{error}</FieldError>}
          {MEDIA_KINDS.map((kind) => {
            const limits = fileLimitsOf(kind, channel);
            return (
              limits && (
                <Flex
                  key={kind}
                  align="baseline"
                  gap="3"
                  justify="space-between"
                  fontSize="xs"
                >
                  <Text color="text.secondary" fontWeight="medium">
                    {t(`type.${kind}`)}
                  </Text>
                  <Text color="text.muted" textAlign="end">
                    {t("file.limits", limits)}
                  </Text>
                </Flex>
              )
            );
          })}
        </>
      }
    />
  );
}
