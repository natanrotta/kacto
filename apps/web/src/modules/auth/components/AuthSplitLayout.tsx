import { useState, type PropsWithChildren } from "react";
import { Box, Flex, Heading, Stack, Text, IconButton } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { FiPlay, FiPause } from "@/design-system/foundations/icons";
import { useReducedMotion } from "@/design-system/motion";
import { AuthControls } from "@/modules/auth/components/AuthControls";
import { BrandLogo } from "@/design-system/media/BrandMark";
import { useAuthLandscape } from "../hooks/useAuthLandscape";
import { LandscapeMenu } from "./LandscapeMenu";
import { AuthLandscape } from "./AuthLandscape";

export function AuthSplitLayout({ children }: PropsWithChildren) {
  const { t } = useTranslation("auth");
  const [paused, setPaused] = useState(false);
  const reduced = useReducedMotion();
  const landscape = useAuthLandscape();
  const night = landscape.period === "night";
  return (
    <Flex
      direction="column"
      position="relative"
      minH="100svh"
      bg="bg.landscape"
      color="text.primary"
      overflow="hidden"
    >
      <AuthLandscape paused={paused || reduced} period={landscape.period} />
      <Flex
        as="header"
        zIndex={1}
        align="center"
        justify="space-between"
        px={{ base: 4, md: 8, lg: "4vw" }}
        py={{ base: 4, lg: 5 }}
      >
        <BrandLogo
          reversed={night}
          width={{ base: "min(26vw, 114px)", md: "150px" }}
        />
        <Flex
          align="center"
          gap={{ base: 0, md: 1 }}
          bg="bg.surface"
          p="1"
          borderRadius="full"
          boxShadow="shadow.control"
        >
          <LandscapeMenu {...landscape} />
          {!reduced && (
            <IconButton
              aria-label={t(paused ? "hero.resume" : "hero.pause")}
              variant="ghost"
              size="sm"
              borderRadius="full"
              onClick={() => setPaused(!paused)}
            >
              {paused ? <FiPlay /> : <FiPause />}
            </IconButton>
          )}
          <AuthControls />
        </Flex>
      </Flex>
      <Flex
        position="relative"
        flex="1"
        w="full"
        maxW="1640px"
        mx="auto"
        align="flex-start"
        justify={{ base: "center", lg: "space-between" }}
        px={{ base: 5, lg: "7vw", xl: "min(8vw, 112px)" }}
        pb={{ base: "140px", lg: "clamp(26px,calc(100svh - 700px),82px)" }}
        pt={{ base: 3, lg: "max(0px, calc(50svh - 394px))" }}
        gap={{ base: 8, xl: "min(5vw, 96px)" }}
      >
        <Stack
          hideBelow="lg"
          gap={6}
          flex="1"
          minW={0}
          color={night ? "white" : "neutral.900"}
        >
          <Heading
            as="h1"
            fontWeight="600"
            fontSize="min(5.35vw,8.5svh,92px)"
            lineHeight="1.08"
            letterSpacing="-0.04em"
          >
            {t("hero.titleLead")}
            <br />
            {t("hero.titleHighlight")}
          </Heading>
          <Text
            fontSize="clamp(16px,1.42vw,24px)"
            lineHeight="1.6"
            textWrap="balance"
          >
            {t("common:platform.tagline")}
          </Text>
        </Stack>
        <Box
          w="full"
          maxW="440px"
          flexShrink={0}
          mt={{ base: "max(0px, calc(50svh - 440px))", lg: 0 }}
        >
          {children}
        </Box>
      </Flex>
    </Flex>
  );
}
