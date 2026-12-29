import { memo, useMemo } from "react";
import { Box, chakra } from "@chakra-ui/react";
import {
  renderEmailBody,
  type EmailVariableContact,
} from "@kacto/shared-types";
import type { EmailBody } from "@/modules/email-marketing/domain/entities/EmailMarketing";

export type PreviewDevice = "desktop" | "mobile";

const WIDTH: Record<PreviewDevice, string> = {
  desktop: "100%",
  mobile: "375px",
};

interface EmailPreviewProps {
  body: EmailBody;
  /** Whose data fills the variables. */
  contact: EmailVariableContact;
  device?: PreviewDevice;
  title: string;
  height?: string;
}

/**
 * The e-mail as it is sent: the template's body with a contact's data and the
 * unsubscribe line every campaign e-mail gets (its link leads nowhere here),
 * by the same function the API sends with. HTML runs in a sandboxed frame with
 * nothing allowed (no script, no form, no navigation of the dashboard): what
 * is pasted is not trusted. Raw text is shown as text, breaks and all.
 */
export const EmailPreview = memo(function EmailPreview({
  body,
  contact,
  device = "desktop",
  title,
  height = "640px",
}: EmailPreviewProps) {
  const email = useMemo(
    () => renderEmailBody(body, contact, null),
    [body, contact],
  );
  const isText = "text" in email;

  return (
    <Box
      w={WIDTH[device]}
      maxW="full"
      mx="auto"
      h={height}
      {...(height === "100%" && { flex: "1", minH: "280px" })}
      bg={isText ? "bg.surface" : "white"}
      borderWidth="1px"
      borderColor="border.subtle"
      borderRadius="lg"
      overflow="hidden"
    >
      {isText ? (
        <Box
          role="document"
          aria-label={title}
          tabIndex={0}
          h="full"
          overflowY="auto"
          px="5"
          py="4"
          fontSize="sm"
          lineHeight="1.6"
          color="text.primary"
          whiteSpace="pre-wrap"
          overflowWrap="anywhere"
          data-cy="email-preview"
        >
          {email.text}
        </Box>
      ) : (
        <chakra.iframe
          title={title}
          sandbox=""
          referrerPolicy="no-referrer"
          srcDoc={email.html}
          w="full"
          h="full"
          border="0"
          data-cy="email-preview"
        />
      )}
    </Box>
  );
});
