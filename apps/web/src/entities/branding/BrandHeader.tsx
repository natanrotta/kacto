import { Box, Flex, Text } from "@chakra-ui/react";
import type { AccountBrandingDTO } from "@pingo/shared-types";
import { accountAccents } from "@pingo/theme";
import { useTranslation } from "react-i18next";
import { BrandMark } from "@/design-system/media/BrandMark";

interface BrandHeaderProps extends AccountBrandingDTO {
  previewLabel?: string;
}

export function BrandHeader({
  displayName,
  logo,
  theme,
  previewLabel,
}: BrandHeaderProps) {
  const { t } = useTranslation("common");
  const name = displayName ?? t("platform.name");
  const { solid } = accountAccents[theme];

  return (
    <Flex
      align="center"
      gap={previewLabel ? "3" : "2.5"}
      px={previewLabel ? "5" : "3.5"}
      py={previewLabel ? "5" : "4"}
      bg="bg.backdrop"
      color="text.rail-hover"
      style={{
        backgroundImage: `linear-gradient(110deg, ${solid}80, transparent 85%)`,
      }}
    >
      <BrandMark logo={logo} decorative />
      <Box minW="0">
        {previewLabel && <Text fontSize="xs">{previewLabel}</Text>}
        <Text fontSize="xl" fontWeight="semibold" title={name} truncate>
          {name}
        </Text>
      </Box>
    </Flex>
  );
}
