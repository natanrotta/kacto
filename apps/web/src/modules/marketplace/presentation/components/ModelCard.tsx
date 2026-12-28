import { memo, useId } from "react";
import { chakra, Flex, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import type { MarketplaceModel } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import { KIND_ICONS } from "@/modules/marketplace/presentation/utils/kindIcons";
import { FiCheck } from "@/shared/components/icons";
import { ToneTile } from "@/shared/components/ui/ToneTile";
import { formatShortDate } from "@/shared/utils/date";
import { ModelContents } from "./ModelContents";

interface ModelCardProps {
  model: MarketplaceModel;
  onOpen: (key: string) => void;
}

/** A model of the marketplace: what it is, what is inside, and when the
 *  account last applied it. The whole card opens it. */
export const ModelCard = memo(function ModelCard({
  model,
  onOpen,
}: ModelCardProps) {
  const { t } = useTranslation("marketplace");
  const id = useId();
  const { key, kind, name, area, description, lastApplied } = model;
  return (
    <chakra.button
      type="button"
      data-cy="marketplace-model"
      aria-label={t("card.open", { name })}
      aria-describedby={`${id}-about ${id}-inside ${id}-applied`}
      onClick={() => onOpen(key)}
      display="flex"
      flexDirection="column"
      gap="3"
      w="full"
      h="full"
      p="4"
      textAlign="left"
      cursor="pointer"
      bg="bg.surface"
      borderWidth="1px"
      borderColor="border.subtle"
      borderRadius="lg"
      boxShadow="shadow.card"
      transition="box-shadow 200ms ease, border-color 150ms ease"
      _hover={{ boxShadow: "shadow.cardHover", borderColor: "border.default" }}
      _focusVisible={{
        outline: "2px solid",
        outlineColor: "border.focus",
        outlineOffset: "2px",
      }}
    >
      <Flex align="center" gap="3" minW={0} w="full">
        <ToneTile icon={KIND_ICONS[kind]} tone="info" />
        <Flex direction="column" minW={0}>
          <Text textStyle="label" color="text.primary" truncate>
            {name}
          </Text>
          <Text textStyle="caption" color="text.muted">
            {t(`areas.${area}`)}
          </Text>
        </Flex>
      </Flex>
      <Text
        id={`${id}-about`}
        fontSize="sm"
        color="text.secondary"
        lineClamp={3}
      >
        {description}
      </Text>
      <Flex id={`${id}-inside`} direction="column" gap="2" w="full">
        <ModelContents model={model} />
      </Flex>
      {lastApplied ? (
        <Flex
          id={`${id}-applied`}
          align="center"
          gap="1.5"
          mt="auto"
          textStyle="caption"
          color="status.success.fg"
        >
          <FiCheck aria-hidden />
          {t(lastApplied.by ? "card.appliedBy" : "card.applied", {
            date: formatShortDate(lastApplied.at),
            name: lastApplied.by,
          })}
        </Flex>
      ) : null}
    </chakra.button>
  );
});
