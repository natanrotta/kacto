import { useId, useState } from "react";
import { Box, Button, Flex, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import type { MarketplacePart } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { EmailPartBody } from "./EmailPartBody";

interface EmailPartDetailsProps {
  part: Extract<MarketplacePart, { type: "email" }>;
}

/** Under an e-mail of a series: its day and format, and the e-mail itself
 *  when the user asks to see it. */
export function EmailPartDetails({ part }: EmailPartDetailsProps) {
  const { t } = useTranslation("marketplace");
  const [isOpen, setOpen] = useState(false);
  const bodyId = useId();
  const { day, format, body, label } = part;
  return (
    <>
      <Flex align="center" gap="2" wrap="wrap">
        <Text textStyle="caption" color="text.muted">
          {[
            day === undefined
              ? null
              : t(day === 0 ? "emails.start" : "emails.day", { day }),
            t(`emails.shapes.${format}`),
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
        {body ? (
          <Button
            size="xs"
            variant="ghost"
            aria-expanded={isOpen}
            aria-controls={isOpen ? bodyId : undefined}
            aria-label={t(isOpen ? "emails.hideOne" : "emails.seeOne", {
              name: label,
            })}
            onClick={() => setOpen(!isOpen)}
            data-cy="marketplace-see-email"
          >
            {t(isOpen ? "emails.hide" : "emails.see")}
          </Button>
        ) : null}
      </Flex>
      {isOpen && body ? (
        <Box id={bodyId} pt="1.5" pb="2">
          <EmailPartBody part={part} />
        </Box>
      ) : null}
    </>
  );
}
