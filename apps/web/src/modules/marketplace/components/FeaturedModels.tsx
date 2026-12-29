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
  { key: "kits-time-comercial-b2b", image: sales },
  { key: "kits-central-de-atendimento", image: support },
  { key: "kits-marketing-por-e-mail", image: email },
] as const;

// A shared green light behind the artwork. The dark left edge keeps the
// carousel copy readable as the illustrations cross-fade.
const SPOTLIGHT = [
  "radial-gradient(ellipse 40% 180% at 90% 10%, color-mix(in srgb, {colors.bg.brand.solid} 78%, transparent), transparent 95%)",
  "linear-gradient(114deg, {colors.bg.backdrop}, color-mix(in srgb, {colors.bg.brand.solid} 27%, {colors.bg.backdrop}) 71%, {colors.bg.backdrop})",
].join(", ");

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
      bg="bg.backdrop"
      bgImage={SPOTLIGHT}
      boxShadow="inset 0 1px 0 {colors.border.rail-strong}"
      overflow="hidden"
      flexShrink={0}
      mb={{ base: 3, md: 5 }}
      px={{ base: 4, md: 7, xl: 9 }}
      py={{ base: 4, md: 5 }}
      h={{ base: "204px", md: "200px" }}
      borderRadius="2xl"
      color="text.rail-hover"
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
          mixBlendMode="luminosity"
        >
          <Box
            position="absolute"
            insetY="0"
            right={{ base: "-36px", md: 0, lg: "64px" }}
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
                base: "linear-gradient(to right, transparent 55%, black 84%), linear-gradient(to bottom, black 72px, transparent 114px)",
                md: "linear-gradient(to right, transparent, black 48%)",
                lg: "linear-gradient(to right, transparent, black 44%, black 89%, transparent)",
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
            <Box as="span" color="bg.brand.from">
              <FiSparkles aria-hidden size={16} />
            </Box>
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
            maxW={{ base: "74%", md: "min(52%, 560px)" }}
            lineClamp={{ base: 3, md: 2 }}
            textWrap="balance"
            css={{ "@media (max-height: 719px)": { display: "none" } }}
          >
            {model.description}
          </Text>
        </Box>
        <Button
          variant="plain"
          bg="bg.brand.solid"
          color="text.onBrand"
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
          gap="1"
          align="center"
          bg="bg.overlay"
          backdropFilter="blur(16px)"
          borderRadius="full"
          borderWidth="1px"
          borderColor="border.rail-strong"
          p="0.5"
          css={{ "@media (max-height: 719px)": { bottom: "3" } }}
        >
          <Flex gap="1.5" ms="3" me="1" hideBelow="sm" aria-hidden>
            {slides.map(({ key }) => (
              <Box
                key={key}
                h="1.5"
                w={key === model.key ? "4" : "1.5"}
                opacity={key === model.key ? 1 : 0.55}
                bg={key === model.key ? "bg.brand.from" : "text.rail-hover"}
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
              color="text.rail-hover"
              bg="bg.rail-hover"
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
