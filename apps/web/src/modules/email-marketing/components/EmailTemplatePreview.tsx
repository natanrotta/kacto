import { memo, useMemo } from "react";
import { Flex, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { renderEmailSubject } from "@kacto/shared-types";
import type { Contact } from "@/modules/contacts";
import type { EmailBody } from "@/modules/email-marketing/domain/entities/EmailMarketing";
import { EmailPreview, type PreviewDevice } from "./EmailPreview";
import { PreviewContactSelect } from "./PreviewContactSelect";
import { useMyEmailData } from "@/modules/email-marketing/hooks/useMyEmailData";

interface EmailTemplatePreviewProps {
  subject: string;
  body: EmailBody;
  device: PreviewDevice;
  /** Whose data it shows; `null` for the member's own. */
  contact: Contact | null;
  onContactChange: (contact: Contact | null) => void;
}

/** The subject and the e-mail as one person gets them. */
export const EmailTemplatePreview = memo(function EmailTemplatePreview({
  subject,
  body,
  device,
  contact,
  onContactChange,
}: EmailTemplatePreviewProps) {
  const { t } = useTranslation("emailMarketing");
  const me = useMyEmailData();
  const person = useMemo(
    () =>
      contact
        ? {
            name: contact.name,
            email: contact.email,
            phone: contact.phone?.e164 ?? null,
          }
        : me,
    [contact, me],
  );
  return (
    <Stack gap="3" h={{ base: "auto", lg: "full" }} minH="320px">
      <Flex align="center" justify="space-between" gap="3" wrap="wrap">
        <Stack flex="1 1 240px" gap="1" minW="0">
          <Text textStyle="overline" color="text.muted">
            {t("editor.subject")}
          </Text>
          <Text
            fontSize="16px"
            fontWeight="600"
            lineHeight="1.4"
            overflowWrap="anywhere"
            color="text.primary"
            data-cy="email-preview-subject"
          >
            {renderEmailSubject(subject, person) || "—"}
          </Text>
        </Stack>
        <PreviewContactSelect value={contact} onChange={onContactChange} />
      </Flex>
      <EmailPreview
        height="100%"
        body={body}
        contact={person}
        device={device}
        title={t("editor.previewTitle")}
      />
    </Stack>
  );
});
