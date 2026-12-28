import { memo } from "react";
import { Box, Flex, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import type { MarketplaceStageDTO } from "@pingo/shared-types";
import { TagDot } from "@/modules/contacts";

interface StageStripProps {
  stages: MarketplaceStageDTO[];
}

/** The stages of a pipeline side by side, as the board shows them. */
export const StageStrip = memo(function StageStrip({
  stages,
}: StageStripProps) {
  const { t } = useTranslation("marketplace");
  return (
    <Flex
      as="ol"
      role="list"
      tabIndex={0}
      aria-label={t("pipeline.stages")}
      data-cy="marketplace-stages"
      gap="2"
      pb="2"
      overflowX="auto"
      listStyleType="none"
      borderRadius="md"
      _focusVisible={{
        outline: "2px solid",
        outlineColor: "border.focus",
        outlineOffset: "2px",
      }}
    >
      {stages.map(({ name, color }) => (
        <Box
          as="li"
          key={name}
          flexShrink={0}
          w="132px"
          p="2.5"
          bg="bg.subtle"
          borderRadius="md"
        >
          <Flex align="center" gap="1.5" minW={0}>
            <TagDot color={color} />
            <Text
              textStyle="caption"
              color="text.primary"
              truncate
              title={name}
            >
              {name}
            </Text>
          </Flex>
          <Box
            aria-hidden
            mt="2.5"
            h="8"
            bg="bg.surface"
            borderWidth="1px"
            borderColor="border.subtle"
            borderRadius="sm"
          />
        </Box>
      ))}
    </Flex>
  );
});
