import { useRef, useState } from "react";
import { Box, Button, Flex, IconButton, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import sales from "@/assets/marketplace/kits.webp";
import support from "@/assets/marketplace/support.webp";
import email from "@/assets/marketplace/email.webp";
import type { MarketplaceModel } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import {
  FiArrowRight,
  FiChevronLeft,
  FiChevronRight,
  FiSparkles,
} from "@/design-system/foundations/icons";
import { useEnterOnChange } from "@/design-system/motion";

const FEATURED = [
  { key: "kits-time-comercial-b2b", image: sales, shade: "{colors.agent.6}" },
  {
    key: "kits-central-de-atendimento",
    image: support,
    shade: "color-mix(in srgb, {colors.agent.5} 64%, black)",
  },
  {
    key: "kits-marketing-por-e-mail",
    image: email,
    shade: "color-mix(in srgb, {colors.agent.1} 75%, black)",
  },
];

interface FeaturedModelsProps {
  models: MarketplaceModel[];
  onOpen: (key: string) => void;
}

/** Only feature kits that are actually available to the current seat. */
export function FeaturedModels({ models, onOpen }: FeaturedModelsProps) {
  const { t } = useTranslation("marketplace");
  const [index, setIndex] = useState(0);
  const slides = FEATURED.flatMap((slide) => {
    const model = models.find(({ key }) => key === slide.key);
    return model ? [{ ...slide, model }] : [];
  });
  const active = index < slides.length ? index : 0;
  const current = slides[active];
  const copy = useRef<HTMLDivElement>(null);
  useEnterOnChange(copy, current?.key, { x: 8, y: 0, durationMs: 220 });
  if (!current) return null;
  const { model } = current;
  return (
    <Flex
      as="section"
      data-cy="marketplace-carousel"
      aria-label={t("featured.title")}
      position="relative"
      isolation="isolate"
      bg="agent.6"
      overflow="hidden"
      flexShrink={0}
      mb={{ base: 3, md: 5 }}
      px={{ base: 4, md: 7, xl: 9 }}
      py={{ base: 4, md: 5 }}
      h={{ base: "204px", md: "200px" }}
      borderRadius="2xl"
      color="text.onBrand"
      css={{
        "@media (max-height: 719px)": { height: "148px", py: "3", mb: "3" },
        "@media (max-height: 520px)": { height: "84px", py: "2" },
      }}
    >
      {slides.map((slide) => (
        <Box
          key={slide.key}
          aria-hidden
          position="absolute"
          inset="0"
          zIndex="-1"
          opacity={slide === current ? 1 : 0}
          _motionSafe={{ transition: "opacity 240ms ease" }}
          bgImage={`linear-gradient(105deg, ${slide.shade}, color-mix(in srgb, ${slide.shade} 75%, black))`}
        >
          <Box
            position="absolute"
            insetY="0"
            right={{ base: "-36px", md: 0 }}
            w={{ base: "100%", md: "auto" }}
            h="full"
            aspectRatio={{ md: "3" }}
            maxW={{ md: "55%" }}
            backgroundImage={`url(${slide.image})`}
            backgroundPosition="right top"
            backgroundRepeat="no-repeat"
            backgroundSize={{ base: "auto 114px", md: "auto 100%" }}
            css={{
              maskImage: {
                base: "linear-gradient(to right, transparent 48%, black 70%), linear-gradient(to bottom, black 72px, transparent 114px)",
                md: "linear-gradient(to right, transparent, black 35%)",
              },
              maskComposite: { base: "intersect", md: "add" },
              "@media (max-height: 520px)": { backgroundSize: "auto 100%" },
            }}
          />
        </Box>
      ))}
      <Flex direction="column" align="start" justify="space-between" w="full">
        <Box ref={copy} aria-live="polite" aria-atomic="true" w="full">
          <Flex
            align="center"
            gap="1.5"
            fontSize="xs"
            fontWeight="semibold"
            letterSpacing="wider"
            textTransform="uppercase"
            mb="2"
            css={{ "@media (max-height: 719px)": { display: "none" } }}
          >
            <FiSparkles aria-hidden size={16} />
            {t("featured.title")}
          </Flex>
          <Text
            as="h2"
            textWrap="balance"
            fontWeight="bold"
            maxW={{ base: "61%", md: "56%" }}
            fontSize={{ base: "2xl", md: "4xl", xl: "display" }}
            letterSpacing="tighter"
            lineHeight="1.15"
            css={{
              "@media (max-height: 719px)": { fontSize: "2xl" },
              "@media (max-height: 520px)": { fontSize: "lg", maxWidth: "70%" },
            }}
          >
            {model.name}
          </Text>
          <Text
            mt="1.5"
            fontSize={{ base: "sm", md: "lg" }}
            lineHeight="1.45"
            maxW={{ base: "78%", md: "min(52%, 560px)" }}
            textWrap="balance"
            css={{ "@media (max-height: 719px)": { display: "none" } }}
          >
            {model.description}
          </Text>
        </Box>
        <Button
          variant="plain"
          bg="text.onBrand"
          color="bg.brand.to"
          h="9"
          flexShrink={0}
          px="4"
          borderRadius="lg"
          _hover={{ opacity: 0.92 }}
          onClick={() => onOpen(model.key)}
          data-cy="marketplace-featured"
        >
          {t("featured.open")} <FiArrowRight aria-hidden />
        </Button>
      </Flex>
      {slides.length > 1 && (
        <Flex
          position="absolute"
          bottom={{ base: 4, md: 5 }}
          right={{ base: 4, md: 6 }}
          gap="2"
          align="center"
          css={{ "@media (max-height: 719px)": { bottom: "3" } }}
        >
          <Flex gap="1.5" me="2" hideBelow="sm" aria-hidden>
            {slides.map(({ key }) => (
              <Box
                key={key}
                h="1.5"
                w={key === model.key ? "4" : "1.5"}
                opacity={key === model.key ? 1 : 0.55}
                bg="text.onBrand"
                borderRadius="full"
                _motionSafe={{
                  transition: "width 200ms ease, opacity 200ms ease",
                }}
              />
            ))}
          </Flex>
          {([-1, 1] as const).map((direction) => (
            <IconButton
              key={direction}
              variant="plain"
              aria-label={t(
                direction === 1 ? "featured.next" : "featured.previous",
              )}
              onClick={() =>
                setIndex((active + direction + slides.length) % slides.length)
              }
              boxSize="8"
              minW="8"
              borderRadius="full"
              color="text.onBrand"
              borderWidth="1px"
              borderColor="border.rail-active"
              bg="bg.rail-hover"
              backdropFilter="blur(12px)"
              _hover={{ bg: "bg.brand.sheen" }}
            >
              {direction === 1 ? <FiChevronRight /> : <FiChevronLeft />}
            </IconButton>
          ))}
        </Flex>
      )}
    </Flex>
  );
}
