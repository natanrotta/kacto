import { useRef, useState } from "react";
import { Box, Button, Flex, IconButton, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import horizon from "@/assets/marketplace/horizon.svg";
import { useColorMode } from "@/design-system/primitives/color-mode";
import type { MarketplaceModel } from "@/modules/marketplace/domain/entities/MarketplaceModel";
import {
  FiArrowRight,
  FiChevronLeft,
  FiChevronRight,
  FiLayers,
} from "@/design-system/foundations/icons";
import { useEnterOnChange } from "@/design-system/motion";

const FEATURED = [
  { key: "kits-time-comercial-b2b", scene: "sales" },
  { key: "kits-central-de-atendimento", scene: "support" },
  { key: "kits-marketing-por-e-mail", scene: "email" },
] as const;

// Small screens need separate layers so the controls do not hide the subject.
function splitArtwork(scene: string, mode: string) {
  return `url("${horizon}#${scene}-${mode}-icon"), url("${horizon}#land-${mode}")`;
}

interface FeaturedModelsProps {
  models: MarketplaceModel[];
  onOpen: (key: string) => void;
}

/** Only feature kits that are actually available to the current seat. */
export function FeaturedModels({ models, onOpen }: FeaturedModelsProps) {
  const { t } = useTranslation("marketplace");
  const { colorMode } = useColorMode();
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
      bg="bg.landscape"
      overflow="hidden"
      flexShrink={0}
      mb={{ base: 3, md: 5 }}
      px={{ base: 4, md: 7, xl: 9 }}
      py={{ base: 4, md: 5 }}
      h={{ base: "204px", md: "200px" }}
      borderRadius="2xl"
      color="text.primary"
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
        >
          <Box
            position="absolute"
            inset="0"
            backgroundImage={{
              base: splitArtwork(slide.scene, colorMode),
              md: `url("${horizon}#${slide.scene}-${colorMode}")`,
            }}
            backgroundPosition={{
              base: "right max(-22vw, -96px) top 8px, right bottom",
              md: "right bottom",
            }}
            backgroundRepeat="no-repeat"
            backgroundSize={{
              base: "min(90%, 435px) auto, min(100%, 540px) auto",
              md: "min(56%, 616px) auto",
            }}
            css={{
              maskImage: {
                base: "linear-gradient(to right, transparent 60%, black 77%)",
                md: "linear-gradient(to right, transparent 52%, black 62%)",
                lg: "linear-gradient(to right, transparent 44%, black 58%)",
              },
              "@media (max-height: 719px)": {
                backgroundSize: {
                  base: "min(78%, 356px) auto, min(87%, 436px) auto",
                  md: "min(57%, 456px) auto",
                },
              },
              "@media (max-height: 520px)": {
                backgroundImage: splitArtwork(slide.scene, colorMode),
                backgroundPosition: {
                  base: "right -17vw top -2px, right bottom",
                  sm: "right 89px top 4px, right bottom",
                },
                backgroundSize: {
                  base: "72% auto, 0 0",
                  sm: "238px auto, 259px auto",
                },
                maskImage: {
                  sm: "linear-gradient(to left, black 238px, transparent 308px)",
                },
              },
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
            color="text.secondary"
            fontWeight="semibold"
            letterSpacing="wider"
            textTransform="uppercase"
            mb="2"
            css={{ "@media (max-height: 719px)": { display: "none" } }}
          >
            <Box as="span">
              <FiLayers aria-hidden size={16} />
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
            color="text.secondary"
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
          bg="color-mix(in srgb, {colors.bg.shell} 94%, transparent)"
          borderRadius="full"
          borderWidth="1px"
          borderColor="border.subtle"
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
                bg={key === model.key ? "text.primary" : "text.muted"}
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
              color="text.primary"
              bg="transparent"
              _hover={{ bg: "bg.hover" }}
            >
              {direction === 1 ? <FiChevronRight /> : <FiChevronLeft />}
            </IconButton>
          ))}
        </Flex>
      )}
    </Flex>
  );
}
