import { Box, Flex, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { TagChip, tagColorToken } from "@/modules/contacts";
import type { MarketplaceModel } from "@/modules/marketplace/domain/entities/MarketplaceModel";

interface ModelContentsProps {
  model: MarketplaceModel;
}

/** What is inside a model, at a glance. */
export function ModelContents({
  model: { stages = [], lostReasons = [], tags = [] },
}: ModelContentsProps) {
  const { t } = useTranslation("marketplace");
  return (
    <>
      {stages.length > 0 ? (
        <Flex direction="column" gap="1.5" w="full">
          <Flex gap="0.5" aria-hidden>
            {stages.map(({ name, color }) => (
              <Box
                key={name}
                flex="1"
                h="1.5"
                borderRadius="full"
                bg={tagColorToken(color)}
              />
            ))}
          </Flex>
          <Text textStyle="caption" color="text.secondary" lineClamp={2}>
            {stages.map(({ name }) => name).join(" › ")}
          </Text>
        </Flex>
      ) : null}
      {lostReasons.length > 0 ? (
        <Text textStyle="caption" color="text.muted" lineClamp={2}>
          {stages.length > 0
            ? t("card.lostReasons", { count: lostReasons.length })
            : lostReasons.join(", ")}
        </Text>
      ) : null}
      {tags.length > 0 ? (
        <Flex gap="1.5" wrap="wrap">
          {tags.map(({ label, color }) => (
            <TagChip key={label} label={label} color={color} />
          ))}
        </Flex>
      ) : null}
    </>
  );
}
