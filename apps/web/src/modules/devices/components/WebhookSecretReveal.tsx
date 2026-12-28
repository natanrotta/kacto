import { Box, Flex } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { SecretField } from "@/design-system/forms/SecretField";
import { CopyButton } from "@/design-system/actions/CopyButton";
import { Notice } from "@/design-system/feedback/Notice";

/** The secret of a new device, which is never shown again: behind dots until
 *  the eye shows it, and copied without being shown. */
export function WebhookSecretReveal({ secret }: { secret: string }) {
  const { t } = useTranslation("devices");
  return (
    <Flex direction="column" gap={4}>
      <Notice>{t("secret.warning")}</Notice>

      <Flex align="flex-end" gap={2}>
        <Box flex="1" minW={0}>
          <SecretField label={t("secret.label")} value={secret} isReadOnly />
        </Box>
        <CopyButton value={secret} ariaLabel={t("secret.copy")} />
      </Flex>
    </Flex>
  );
}
