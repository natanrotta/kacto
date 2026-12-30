import { MarketplaceTile } from "@/design-system/media/MarketplaceTile";
import { useAuth } from "@/modules/auth";
import { memo } from "react";
import { Box, chakra, Flex, Icon } from "@chakra-ui/react";
import { Link, useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Tooltip } from "@/design-system/primitives/tooltip";
import { AccountMenu } from "@/app/layout/AccountMenu";
import { BrandMark } from "@/design-system/media/BrandMark";
import { UnreadDot } from "@/app/layout/UnreadDot";
import { NavCount } from "@/app/layout/NavCount";
import {
  activeNavigationIndex,
  navigationFor,
  type NavigationCounts,
  type NavigationItem,
} from "@/app/layout/navigation";
import { ROUTE_PATHS } from "@/app/router/RoutePaths";
import { RAIL_WIDTH } from "@/shared/constants/layout";
import { useArrowKeyFocus } from "@/shared/hooks/useArrowKeyFocus";

const RailLink = chakra(Link);

/** An item (44px) and the gap after it. */
const ITEM_STEP = 52;

interface AppRailProps {
  counts: NavigationCounts;
}

/**
 * The column of icons on the backdrop. The active item is a tab of the panel's
 * own color that reaches into it, and it slides to the next item instead of
 * jumping (it jumps under reduced motion). The arrows move between the items;
 * the account menu sits at the bottom.
 */
export function AppRail({ counts }: AppRailProps) {
  const { t } = useTranslation("common");
  const { pathname } = useLocation();
  const items = navigationFor(useAuth().user?.active);
  const shortcuts = ["styleguide", "marketplace"].flatMap((key) =>
    items.filter(({ id }) => id === key),
  );
  const navigationItems = items.filter((item) => !shortcuts.includes(item));
  const activeIndex = activeNavigationIndex(pathname, navigationItems);
  const handleKeyDown = useArrowKeyFocus("vertical");

  return (
    <Flex
      position="relative"
      w={RAIL_WIDTH}
      flexShrink={0}
      direction="column"
      align="center"
    >
      <Box
        aria-hidden
        position="absolute"
        insetBlock="0"
        left="12px"
        w="52px"
        borderRadius="2xl"
        bg="bg.rail"
        borderWidth="1px"
        borderColor="border.rail"
        boxShadow="shadow.rail"
      />
      <RailLink
        to={ROUTE_PATHS.home}
        aria-label={`${t("platform.name")} · ${t("nav.home")}`}
        data-cy="brand-home"
        position="relative"
        mt={1}
        display="grid"
        placeItems="center"
        boxSize="44px"
        flexShrink={0}
        borderRadius="14px"
        _motionSafe={{
          transition: "transform 180ms ease",
          _hover: { transform: "translateY(-1px)" },
          _active: { transform: "translateY(1px)" },
        }}
        _focusVisible={{ outline: "2px solid", outlineColor: "border.focus" }}
      >
        <BrandMark decorative />
      </RailLink>

      <Flex
        as="nav"
        aria-label={t("layout.mainNavigation")}
        position="relative"
        w="full"
        direction="column"
        align="center"
        flex="1"
        minH="0"
        gap={2}
        mt="22px"
        mb="3"
        css={{ "@media (max-height: 640px)": { mt: "2" } }}
        onKeyDown={handleKeyDown}
      >
        <Flex
          position="relative"
          direction="column"
          align="center"
          w="full"
          minH="0"
          gap={2}
          css={{
            "@media (max-height: 640px)": {
              // Keep the store in view and leave room for the focus outline.
              "--rail-inset": "6px",
              paddingBlock: "var(--rail-inset)",
              scrollPaddingBlock: "var(--rail-inset)",
              overflowY: "auto",
              scrollbarWidth: "none",
            },
          }}
        >
          <ActiveTab
            index={activeIndex}
            isSettings={navigationItems[activeIndex]?.id === "settings"}
          />
          {navigationItems.map((item, index) => (
            <RailItem
              key={item.id}
              item={item}
              isActive={index === activeIndex}
              count={counts[item.id] ?? 0}
            />
          ))}
        </Flex>
        {shortcuts.length > 0 && (
          <Flex direction="column" gap="2" mt="auto" flexShrink={0}>
            {shortcuts.map((item) => (
              <RailItem
                key={item.id}
                item={item}
                isActive={activeNavigationIndex(pathname, [item]) === 0}
                count={0}
              />
            ))}
          </Flex>
        )}
      </Flex>

      <Box position="relative" mb={2}>
        <AccountMenu placement="right-end" />
      </Box>
    </Flex>
  );
}

interface RailItemProps {
  item: NavigationItem;
  isActive: boolean;
  /** What waits behind the item; nothing is drawn at zero. */
  count: number;
}

const RailItem = memo(function RailItem({
  item,
  isActive,
  count,
}: RailItemProps) {
  const { t } = useTranslation("common");
  const ItemIcon = item.icon;
  const label = t(item.labelKey);
  const isShortcut = item.id === "marketplace" || item.id === "styleguide";

  return (
    // Around the link, so the name also shows on keyboard focus.
    <Tooltip
      content={item.badge ? `${label} · ${item.badge}` : label}
      positioning={{ placement: "right" }}
      openDelay={200}
    >
      <RailLink
        to={item.to}
        aria-current={isActive ? "page" : undefined}
        aria-label={
          count > 0
            ? t(item.id === "inbox" ? "nav.withUnread" : "nav.withPending", {
                label,
                count,
              })
            : label
        }
        data-cy={`nav-${item.id}`}
        position="relative"
        zIndex={1}
        display="inline-flex"
        alignItems="center"
        justifyContent="center"
        boxSize="44px"
        flexShrink={0}
        borderRadius="lg"
        outline={isActive && isShortcut ? "2px solid" : undefined}
        outlineColor="border.rail-active"
        color={isActive ? "text.brand" : "text.rail"}
        transition="color 0.25s ease, background-color 0.2s ease, transform 0.25s var(--chakra-easings-bounce)"
        // The glyph grows a little under the pointer and the item sinks on a
        // press, both with a small bounce.
        css={{
          "& > svg": {
            transition: "transform 0.35s var(--chakra-easings-bounce)",
          },
        }}
        _hover={
          isActive
            ? undefined
            : {
                color: "text.rail-hover",
                bg: "bg.rail-hover",
                "& > svg": { transform: "scale(1.1)" },
              }
        }
        _active={{ transform: "scale(0.9)" }}
        _focusVisible={{
          outline: "2px solid",
          outlineColor: "border.focus",
          outlineOffset: isActive && item.id === "settings" ? "-4px" : "2px",
        }}
      >
        {item.id === "inbox" && count > 0 ? (
          <Flex direction="column" align="center" gap="2px">
            <Icon boxSize="17px" strokeWidth={1.8}>
              <ItemIcon />
            </Icon>
            <NavCount count={count} />
          </Flex>
        ) : item.id === "marketplace" ? (
          <MarketplaceTile />
        ) : item.id === "styleguide" ? (
          <Flex
            aria-hidden
            align="center"
            justify="center"
            boxSize="36px"
            borderRadius="12px"
            color="text.onBrand"
            fontSize="2xl"
            bgImage="radial-gradient(100% 85% at 25% 0%, {colors.bg.shine/20}, transparent), linear-gradient(145deg, {colors.neutral.600}, {colors.neutral.700} 55%, {colors.neutral.800})"
            boxShadow="inset 0 1px 0 {colors.border.rail-strong}, 0 0 0 1px {colors.neutral.600}"
            _motionSafe={{
              transition: "transform 200ms ease",
              _hover: { transform: "translateY(-2px) scale(1.05)" },
            }}
          >
            <ItemIcon />
          </Flex>
        ) : (
          <Icon boxSize="19px" strokeWidth={1.7}>
            <ItemIcon />
          </Icon>
        )}
        {count > 0 && item.id !== "inbox" && <UnreadDot />}
      </RailLink>
    </Tooltip>
  );
});

/** The tab and its inverted corners match the surface at the panel's left edge. */
function ActiveTab({
  index,
  isSettings,
}: {
  index: number;
  isSettings: boolean;
}) {
  const corner = (at: string) =>
    `radial-gradient(circle at ${at}, transparent 13.5px, var(--page-surface) 14px)`;

  return (
    <Box
      aria-hidden
      data-cy="nav-active-tab"
      position="absolute"
      left="16px"
      right="-1px"
      h="44px"
      top="var(--rail-inset, 0px)"
      // `transform`, not `top`: the slide runs on the compositor.
      transform={`translateY(${Math.max(index, 0) * ITEM_STEP}px)`}
      opacity={index >= 0 ? 1 : 0}
      borderStartRadius="lg"
      css={isSettings ? { "--page-surface": "{colors.bg.shell}" } : undefined}
      bg="var(--page-surface)"
      pointerEvents="none"
      transition="transform var(--chakra-durations-base) var(--chakra-easings-slide), opacity var(--chakra-durations-fast) ease"
      _motionReduce={{ transition: "none" }}
      _before={{
        content: '""',
        position: "absolute",
        right: 0,
        top: "-14px",
        boxSize: "14px",
        backgroundImage: corner("0 0"),
      }}
      _after={{
        content: '""',
        position: "absolute",
        right: 0,
        bottom: "-14px",
        boxSize: "14px",
        backgroundImage: corner("0 100%"),
      }}
    />
  );
}
