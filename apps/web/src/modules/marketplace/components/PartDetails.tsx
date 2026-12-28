import { type ReactNode, useId, useState } from "react";
import { Box, Button, Flex, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";

interface PartDetailsProps {
  of: "emails" | "agents";
  name: string;
  /** Always there, under the name. */
  note: string;
  /** What the button shows; none, no button. */
  children: ReactNode;
}

/** Under a piece of a list: a line about it, and the piece itself when the
 *  user asks to see it. */
export function PartDetails({ of, name, note, children }: PartDetailsProps) {
  const { t } = useTranslation("marketplace");
  const [isOpen, setOpen] = useState(false);
  const bodyId = useId();
  return (
    <>
      <Flex align="center" gap="2" wrap="wrap">
        <Text textStyle="caption" color="text.muted">
          {note}
        </Text>
        {children ? (
          <Button
            size="xs"
            variant="ghost"
            aria-expanded={isOpen}
            aria-controls={isOpen ? bodyId : undefined}
            aria-label={t(isOpen ? `${of}.hideOne` : `${of}.seeOne`, { name })}
            onClick={() => setOpen(!isOpen)}
            data-cy={`marketplace-see-${of}`}
          >
            {t(isOpen ? `${of}.hide` : `${of}.see`)}
          </Button>
        ) : null}
      </Flex>
      {isOpen && children ? (
        <Box id={bodyId} pt="1.5" pb="2">
          {children}
        </Box>
      ) : null}
    </>
  );
}
