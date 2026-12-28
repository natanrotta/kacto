import type { ReactNode } from "react";
import { Box, Flex, Heading, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import type { SettingsSectionKey } from "@/shared/constants/settings";

/** The active section uses the same title as its navigation link. */
export function SettingsHeader({
  section,
  children,
}: {
  section: SettingsSectionKey;
  children?: ReactNode;
}) {
  const { t } = useTranslation("settings");
  return (
    <Flex
      as="header"
      align="center"
      gap="3"
      wrap="wrap"
      mb="4"
      data-cy="settings-header"
    >
      <Box flex="1 1 280px" minW="0">
        <Heading
          as="h2"
          id="settings-section-title"
          fontSize="xl"
          fontWeight="semibold"
          letterSpacing="-0.01em"
          color="text.primary"
        >
          {t(`page.nav.${section}.label`)}
        </Heading>
        <Text fontSize="sm" color="text.muted" mt="1">
          {t(`page.nav.${section}.description`)}
        </Text>
      </Box>
      {children && (
        <Flex gap="2" align="center" wrap="wrap" maxW="full">
          {children}
        </Flex>
      )}
    </Flex>
  );
}
