import { memo, useId, useRef } from "react";
import { Box, Button, chakra, Flex, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import type { MarketplaceModel } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import {
  FiCheckCircle,
  FiPlus,
  FiEye,
} from "@/design-system/foundations/icons";
import { usePopIn } from "@/design-system/motion";
import { ModelIcon } from "./ModelIcon";

interface ModelCardProps {
  model: MarketplaceModel;
  onOpen: (key: string, configure?: boolean) => void;
}

export const ModelCard = memo(function ModelCard({
  model,
  onOpen,
}: ModelCardProps) {
  const { t } = useTranslation("marketplace");
  const id = useId();
  const { key, kind, name, area, description, lastApplied } = model;
  const badge = useRef<HTMLDivElement>(null);
  const install = useRef<HTMLButtonElement>(null);
  usePopIn(badge, !!lastApplied);
  usePopIn(install, !lastApplied);
  return (
    <Flex
      as="article"
      position="relative"
      direction="column"
      gap="2.5"
      h="full"
      p="4"
      bg="bg.surface"
      borderWidth="1px"
      borderColor="border.subtle"
      borderRadius="xl"
      boxShadow="none"
      transition="box-shadow 200ms ease, border-color 150ms ease"
      _hover={{ boxShadow: "shadow.card", borderColor: "border.default" }}
      _focusWithin={{ borderColor: "border.strong" }}
    >
      <Flex gap="2.5" align="center">
        <ModelIcon kind={kind} compact />
        <Box minW="0">
          <Text
            as="h3"
            fontSize="lg"
            lineHeight="1.25"
            fontWeight="semibold"
            letterSpacing="tight"
            overflowWrap="anywhere"
          >
            {name}
          </Text>
          <Text fontSize="xs" mt="0.5" color="text.muted">
            {t(`types.${kind}`)} · {t(`areas.${area}`)}
          </Text>
        </Box>
      </Flex>
      <Box id={id}>
        <Text
          fontSize="sm"
          lineHeight="1.5"
          color="text.secondary"
          lineClamp={2}
        >
          {description}
        </Text>
      </Box>
      <Flex
        mt="auto"
        align="center"
        justify="space-between"
        gap="2"
        wrap="wrap"
      >
        <chakra.button
          type="button"
          data-cy="marketplace-model"
          aria-label={t("card.open", { name })}
          aria-describedby={id}
          onClick={() => onOpen(key)}
          display="inline-flex"
          alignItems="center"
          gap="1.5"
          fontSize="sm"
          fontWeight="medium"
          color="text.secondary"
          cursor="pointer"
          minH="8"
          _after={{
            content: '""',
            position: "absolute",
            inset: 0,
            borderRadius: "xl",
          }}
          _hover={{ color: "text.brand" }}
          _focusVisible={{
            outline: "none",
            _after: { outline: "2px solid", outlineColor: "border.focus" },
          }}
        >
          <FiEye size={16} aria-hidden />{" "}
          {t(lastApplied ? "card.details" : "card.preview")}
        </chakra.button>
        {lastApplied ? (
          <Flex
            ref={badge}
            align="center"
            gap="1.5"
            borderRadius="full"
            color="status.success.fg"
            bg="status.success.bg"
            px="3"
            py="1.5"
            fontSize="xs"
            fontWeight="medium"
          >
            <FiCheckCircle aria-hidden size={15} />
            {t("card.installed")}
          </Flex>
        ) : (
          <Button
            ref={install}
            type="button"
            variant="plain"
            position="relative"
            bg="bg.shell"
            boxShadow="inset 0 0 0 1px {colors.border.default}"
            color="text.brand"
            _hover={{
              bg: "bg.brand.solid",
              color: "text.onBrand",
              boxShadow: "none",
            }}
            aria-label={t("card.installModel", { name })}
            data-cy="marketplace-install"
            onClick={() => onOpen(key, true)}
          >
            <FiPlus aria-hidden />
            {t("card.install")}
          </Button>
        )}
      </Flex>
    </Flex>
  );
});
