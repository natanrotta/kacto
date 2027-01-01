import { Suspense } from "react";
import {
  Box,
  chakra,
  Flex,
  IconButton,
  Skeleton,
  Text,
} from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { NavLink, Outlet } from "react-router-dom";
import { NAVIGATION } from "@/app/layout/navigation";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { ColorModeToggle } from "@/design-system/actions/ColorModeToggle";
import { FiLogOut } from "@/design-system/foundations/icons";
import { BrandMark } from "@/design-system/media/BrandMark";
import { Avatar } from "@/design-system/primitives/avatar";
import { useAuth } from "@/modules/auth/hooks/useAuth";

const RailLink = chakra(NavLink);

/**
 * The frame of the signed-in panel: the brand, the modules and the session on
 * the backdrop (graphite in both colour modes, so it takes the rail tokens),
 * the page in the panel beside it. It is exactly the screen, so
 * `main` is the only scroll root.
 */
export function AppShell() {
  const { t } = useTranslation("admin");
  const { user, signOut, isSubmitting } = useAuth();

  return (
    <Flex
      data-app-shell=""
      data-layout="wide"
      direction={{ base: "column", md: "row" }}
      h="100dvh"
      overflow="hidden"
      bg="bg.backdrop"
      p="2"
      gap="2"
    >
      <Flex
        as="aside"
        direction={{ base: "row", md: "column" }}
        align={{ base: "center", md: "stretch" }}
        w={{ base: "full", md: "216px" }}
        flexShrink={0}
        gap="3"
        px="2"
        py={{ base: 1, md: 3 }}
      >
        <RailLink
          to={ROUTE_PATHS.home}
          display="flex"
          alignItems="center"
          gap="2"
          px="2"
          borderRadius="lg"
          _focusVisible={{ outline: "2px solid", outlineColor: "border.focus" }}
        >
          <BrandMark decorative size={28} />
          <Text
            fontWeight="600"
            letterSpacing="-0.02em"
            color="text.rail-hover"
            hideBelow="md"
          >
            {t("brand")}
          </Text>
        </RailLink>

        <Flex
          as="nav"
          aria-label={t("nav.label")}
          direction={{ base: "row", md: "column" }}
          gap="1"
          flex="1"
          minW="0"
          overflowX={{ base: "auto", md: "visible" }}
        >
          {NAVIGATION.map(({ id, label, to, icon: Glyph }) => (
            <RailLink
              key={id}
              to={to}
              display="flex"
              alignItems="center"
              gap="2"
              h="36px"
              px="3"
              borderRadius="lg"
              fontSize="sm"
              fontWeight="500"
              color="text.rail"
              whiteSpace="nowrap"
              _hover={{ bg: "bg.rail-hover", color: "text.rail-hover" }}
              _focusVisible={{
                outline: "2px solid",
                outlineColor: "border.focus",
              }}
              _currentPage={{ bg: "bg.rail", color: "text.rail-hover" }}
            >
              <Glyph size={16} aria-hidden />
              {t(`nav.${label}`)}
            </RailLink>
          ))}
        </Flex>

        <Flex
          direction={{ base: "row", md: "column" }}
          align={{ base: "center", md: "stretch" }}
          gap="3"
          minW="0"
        >
          <Flex align="center" gap="2" px="2" minW="0" hideBelow="md">
            <Avatar size="xs" name={user?.name} />
            <Box minW="0" flex="1">
              <Text
                fontSize="sm"
                fontWeight="500"
                color="text.rail-hover"
                truncate
              >
                {user?.name}
              </Text>
              <Text fontSize="xs" color="text.rail" truncate>
                {user?.email}
              </Text>
            </Box>
          </Flex>
          <Flex align="center" justify="space-between" gap="2" px="1">
            <ColorModeToggle />
            <IconButton
              aria-label={t("nav.signOut")}
              title={t("nav.signOut")}
              variant="ghost"
              size="sm"
              color="text.rail"
              _hover={{ bg: "bg.rail-hover", color: "text.rail-hover" }}
              loading={isSubmitting}
              onClick={() => void signOut()}
            >
              <FiLogOut />
            </IconButton>
          </Flex>
        </Flex>
      </Flex>

      <Box
        as="main"
        data-app-scroll=""
        flex="1"
        minW="0"
        minH="0"
        overflowY="auto"
        overscrollBehavior="contain"
        bg="bg.canvas"
        borderRadius="2xl"
        css={{ "--page-surface": "{colors.bg.canvas}" }}
      >
        <Suspense fallback={<Skeleton h="40" m="4" borderRadius="xl" />}>
          <Outlet />
        </Suspense>
      </Box>
    </Flex>
  );
}
