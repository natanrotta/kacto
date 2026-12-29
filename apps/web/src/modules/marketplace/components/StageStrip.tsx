import { memo } from "react";
import { Box, Flex, Grid, Stack, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import type { MarketplaceStageDTO } from "@kacto/shared-types";
import { tagColorToken } from "@/modules/contacts";

interface StageStripProps {
  stages: MarketplaceStageDTO[];
}

/** The real stages, in order, with illustrative cards. Wrap entire columns
 * on small screens so the last stage and long labels stay readable. */
export const StageStrip = memo(function StageStrip({
  stages,
}: StageStripProps) {
  const { t } = useTranslation("marketplace");
  return (
    <Stack gap="3">
      <Text as="h3" fontSize="md" fontWeight="semibold">
        {t("pipeline.stages")} · {stages.length}
      </Text>
      <Grid
        as="ol"
        role="list"
        aria-label={t("pipeline.stages")}
        data-cy="marketplace-stages"
        gap="2.5"
        listStyleType="none"
        css={{ counterReset: "stage" }}
        templateColumns={`repeat(auto-fit, minmax(min(100%, ${stages.length <= 7 ? 108 : 146}px), 1fr))`}
      >
        {stages.map(({ name, color }, index) => (
          <Stack
            as="li"
            key={name}
            gap="2"
            p="2.5"
            bg="bg.sunken"
            borderRadius="lg"
            css={{ counterIncrement: "stage" }}
          >
            <Box
              aria-hidden
              h="1"
              bg={tagColorToken(color)}
              borderRadius="full"
            />
            <Text
              as="span"
              fontSize="sm"
              fontWeight="medium"
              lineHeight="1.4"
              overflowWrap="anywhere"
              _before={{ content: 'counter(stage) ". "', color: "text.muted" }}
            >
              {name}
            </Text>
            <Flex
              aria-hidden
              align="center"
              gap="2"
              mt="auto"
              p="2"
              bg="bg.surface"
              borderWidth="1px"
              borderColor="border.subtle"
              borderRadius="md"
              boxShadow="shadow.card"
            >
              <Box
                boxSize="5"
                borderRadius="full"
                bg={tagColorToken(color)}
                opacity="0.22"
              />
              <Stack flex="1" gap="1">
                <Box
                  h="1"
                  w={index % 2 ? "70%" : "86%"}
                  bg="border.default"
                  borderRadius="full"
                />
                <Box h="1" w="48%" bg="border.subtle" borderRadius="full" />
              </Stack>
            </Flex>
          </Stack>
        ))}
      </Grid>
    </Stack>
  );
});
