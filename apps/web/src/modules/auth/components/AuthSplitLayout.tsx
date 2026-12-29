import { useState, type PropsWithChildren } from "react";
import {
  Box,
  Flex,
  Heading,
  Stack,
  Text,
  IconButton,
} from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { FiPlay, FiPause } from "@/design-system/foundations/icons";
import { useReducedMotion } from "@/design-system/motion";
import { AuthControls } from "@/modules/auth/components/AuthControls";
import { BrandLogo } from "@/design-system/media/BrandMark";
import { AuthLandscape } from "./AuthLandscape";

export function AuthSplitLayout({ children }: PropsWithChildren) {
  const { t } = useTranslation("auth");
  const [paused, setPaused] = useState(false);
  const reduced = useReducedMotion();
  return (
    <Flex
      direction="column"
      position="relative"
      minH="100svh"
      bg="bg.landscape"
      color="text.primary"
      overflow="hidden"
    >
      <AuthLandscape paused={paused || reduced} />
      <Flex
        as="header"
        zIndex={1}
        align="center"
        justify="space-between"
        px={{ base: 4, md: 8, lg: "4vw" }}
        py={{ base: 4, lg: 5 }}
      >
        <BrandLogo width={{ base: "114px", md: "150px" }} />
        <Flex gap="1" align="center">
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
        maxW="1420px"
        mx="auto"
        align="flex-start"
        justify={{ base: "center", lg: "space-between" }}
        px={{ base: 5, lg: "7vw", xl: "8vw" }}
        pb={{ base: "140px", lg: "clamp(26px,calc(100svh - 700px),82px)" }}
        pt={{ base: 3, lg: 0 }}
        gap={8}
      >
        <Stack
          hideBelow="lg"
          gap={5}
          maxW="50%"
          alignSelf="flex-start"
          pt="clamp(32px, 8svh, 170px)"
        >
          <Heading
            as="h1"
            fontWeight="600"
            fontSize="min(5.25vw,8.3svh,80px)"
            lineHeight="1.02"
            letterSpacing="-0.055em"
          >
            {t("hero.titleLead")}
            <br />
            {t("hero.titleHighlight")}
          </Heading>
          <Text fontSize="clamp(16px,1.24vw,20px)" lineHeight="1.5" maxW="39ch">
            {t("common:platform.tagline")}
          </Text>
        </Stack>
        <Box
          w="full"
          maxW="440px"
          mt={{
            base: "max(0px, calc(50svh - 440px))",
            lg: "max(0px, calc(50svh - 394px))",
          }}
        >
          {children}
        </Box>
      </Flex>
    </Flex>
  );
}
