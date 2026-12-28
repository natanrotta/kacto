import { Box, Flex, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { TagChip, tagColorToken } from "@/modules/contacts";
import type { MarketplaceModel } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { EmailContents } from "./EmailContents";

interface ModelContentsProps {
  model: MarketplaceModel;
}

/** What is inside a model, at a glance. */
export function ModelContents({ model }: ModelContentsProps) {
  const { t } = useTranslation("marketplace");
  const {
    kind,
    stages = [],
    fieldTemplates = [],
    lostReasons = [],
    tags = [],
  } = model;
  if (kind === "emails") return <EmailContents model={model} />;
  if (kind === "tags")
    return (
      <Flex gap="1.5" wrap="wrap">
        {tags.map(({ label, color }) => (
          <TagChip key={label} label={label} color={color} />
        ))}
      </Flex>
    );
  if (kind !== "pipeline")
    return (
      <Text textStyle="caption" color="text.muted" lineClamp={2}>
        {[
          ...fieldTemplates.flatMap(({ fields }) =>
            fields.map(({ label }) => label),
          ),
          ...lostReasons,
        ].join(", ")}
      </Text>
    );
  const inside = [
    ["card.fieldTemplates", fieldTemplates.length],
    ["card.lostReasons", lostReasons.length],
    ["card.tags", tags.length],
  ] as const;
  return (
    <>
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
      <Text textStyle="caption" color="text.muted">
        {inside
          .filter(([, count]) => count > 0)
          .map(([label, count]) => t(label, { count }))
          .join(" · ")}
      </Text>
    </>
  );
}
