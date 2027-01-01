import { Flex, IconButton, Box } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { FiX } from "@/design-system/foundations/icons";
import { ContactPicker } from "@/modules/pipeline";
import type { Contact } from "@/modules/contacts";

export function ContactField({
  id,
  value,
  onChange,
}: {
  id: string | null;
  value?: Contact | null;
  onChange: (id: string | null) => void;
}) {
  const { t } = useTranslation("calendar");
  return (
    <Flex gap="1" align="end">
      <Box flex="1" minW={0}>
        <ContactPicker
          tags={[]}
          value={value ?? null}
          onChange={(item) => onChange(item.id)}
        />
      </Box>
      {id && (
        <IconButton
          variant="ghost"
          size="sm"
          aria-label={t("clear")}
          onClick={() => onChange(null)}
        >
          <FiX />
        </IconButton>
      )}
    </Flex>
  );
}
