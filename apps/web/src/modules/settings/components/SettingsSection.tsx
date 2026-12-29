import type { ReactNode } from "react";
import { Box, Text } from "@chakra-ui/react";

interface SettingsSectionProps {
  title: string;
  description: string;
  children: ReactNode;
  /** The last of a panel has no line under it. */
  isLast?: boolean;
}

export function SettingsSection({
  title,
  description,
  children,
  isLast = false,
}: SettingsSectionProps) {
  return (
    <Box
      as="section"
      display="grid"
      gridTemplateColumns={{
        base: "minmax(0, 1fr)",
        lg: "minmax(0, 1fr) minmax(0, 1.5fr)",
      }}
      columnGap="6"
      rowGap="4"
      px={{ base: 3, md: 5 }}
      py="4"
      borderBottomWidth={isLast ? 0 : "1px"}
      borderColor="border.subtle"
    >
      <Box minW={0}>
        <Text as="h3" textStyle="sectionTitle" color="text.primary">
          {title}
        </Text>
        <Text fontSize="sm" color="text.muted" mt="1" maxW="44ch">
          {description}
        </Text>
      </Box>
      <Box minW={0}>{children}</Box>
    </Box>
  );
}
