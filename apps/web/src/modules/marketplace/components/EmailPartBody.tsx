import { chakra, Stack, Text } from "@chakra-ui/react";
import { renderEmailSubject } from "@pingo/shared-types";
import { useTranslation } from "react-i18next";
import { EmailPreview, useMyEmailData } from "@/modules/email-marketing";
import type { MarketplacePart } from "@/modules/marketplace/domain/entities/MarketplaceModel";

interface EmailPartBodyProps {
  part: Extract<MarketplacePart, { type: "email" }>;
}

/** The subject and the e-mail as the user would get it. Once applied it has
 *  no body: the template does. */
export function EmailPartBody({
  part: { label, subject, body },
}: EmailPartBodyProps) {
  const { t } = useTranslation("marketplace");
  const me = useMyEmailData();
  return (
    <Stack gap="2">
      <Text fontSize="sm" color="text.secondary">
        <chakra.span fontWeight="600" color="text.primary">
          {t("emails.subject")}:
        </chakra.span>{" "}
        {renderEmailSubject(subject, me)}
      </Text>
      {body ? (
        <EmailPreview
          body={body}
          contact={me}
          title={t("emails.preview", { name: label })}
          height="380px"
        />
      ) : null}
    </Stack>
  );
}
