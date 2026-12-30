import { Flex, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { MEDIA_KINDS, type DeviceType } from "@kacto/shared-types";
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
  return (
    <FileSelectionModal
      title={chat("composer.attachmentTitle")}
      confirmLabel={chat("composer.attach")}
      dataCy="composer-dropzone"
      onClose={onClose}
      onConfirm={onAttach}
      accept={acceptOfChannel(channel)}
      validate={(file) => {
        const kind = sendTypeOfFile(file, channel);
        if (!kind) return t("file.errors.type");
        const checked = checkChannelFile(file, kind, channel);
        if (checked.problem)
          return t(`file.errors.${checked.problem}`, {
            max:
              checked.problem === "size" ? formatLimit(checked.maxBytes) : "",
          });
      }}
      rules={MEDIA_KINDS.map((kind) => {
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
    />
  );
}
