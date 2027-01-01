import { MOTION } from "@/design-system/motion";
import { memo } from "react";
import { Box, Button, Flex, Icon, Text, VStack } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { FiInbox, FiSearch } from "@/design-system/foundations/icons";
import type { IconType } from "@/design-system/foundations/icons";

interface EmptyStateProps {
  title: string;
  description?: string;
  actionDisabled?: boolean;
  actionLabel?: string;
  onAction?: () => void;
  /** Secondary action shown as a ghost link next to the primary CTA. */
  secondaryActionLabel?: string;
  onSecondaryAction?: () => void;
  icon?: IconType;
  size?: "xs" | "sm" | "md" | "lg";
}

const PADDING_Y = {
  xs: { base: 3, md: 4 },
  sm: { base: 7, md: 8 },
  md: { base: 12, md: 14 },
  lg: { base: 16, md: 24 },
} as const;

/** The quiet xs tile is for repeated or narrow slots, such as board columns. */
const ART = {
  xs: { art: "52px", inset: "5px", tile: "30px", radius: "10px", icon: "14px" },
  sm: { art: "76px", inset: "9px", tile: "38px", radius: "12px", icon: "16px" },
  md: {
    art: "116px",
    inset: "16px",
    tile: "54px",
    radius: "16px",
    icon: "22px",
  },
  lg: {
    art: "116px",
    inset: "16px",
    tile: "54px",
    radius: "16px",
    icon: "22px",
  },
} as const;

/** Each part rises in after the one before (`.es-t`, `.es-d`, `.es-a`). */
function riseIn(delayMs: number) {
  return {
    animation: `kacto-es-in ${MOTION.base}ms var(--chakra-easings-out) ${delayMs}ms backwards`,
  } as const;
}

const STILL = { _motionReduce: { animation: "none" } } as const;

/**
 * The empty state (`.es`): a living picture over a title, one line of help
 * and an optional action. The picture is a blue halo that breathes, a dashed
 * ring that turns, a second ring that pulses out, three dots on an orbit and,
 * in the middle, a raised tile with the icon that floats while a streak of
 * light crosses it. Only `transform` and `opacity` move; every loop stops
 * under reduced motion. Decorative: the title says it in words.
 */
function EmptyStateComponent({
  title,
  description,
  actionDisabled,
  actionLabel,
  onAction,
  secondaryActionLabel,
  onSecondaryAction,
  icon: IconComponent = FiInbox,
  size = "md",
}: EmptyStateProps) {
  const art = ART[size];
  const compact = size === "xs";
  const isSmall = compact || size === "sm";

  return (
    <VStack
      gap="0"
      textAlign="center"
      py={PADDING_Y[size]}
      px={4}
      data-cy="empty-state"
      data-size={size}
      minW="0"
      w="full"
      {...riseIn(0)}
      {...STILL}
    >
      <Flex
        aria-hidden
        data-cy="empty-state-art"
        css={compact ? { "& *, & *::after": { animation: "none" } } : undefined}
        position="relative"
        align="center"
        justify="center"
        boxSize={art.art}
        flexShrink={0}
        mb={isSmall ? "2.5" : "3.5"}
      >
        <Box
          position="absolute"
          inset="6px"
          borderRadius="full"
          bgImage="radial-gradient(closest-side, {colors.brand.muted}, transparent)"
          animation="kacto-es-breath 4.4s ease-in-out infinite"
          {...STILL}
        />
        <Box
          position="absolute"
          inset={art.inset}
          borderRadius="full"
          borderWidth="1px"
          borderStyle="dashed"
          borderColor="border.strong"
          animation="kacto-spin 28s linear infinite"
          {...STILL}
        />
        <Box
          position="absolute"
          inset="2px"
          borderRadius="full"
          borderWidth="1px"
          borderColor="brand.emphasized"
          opacity={0}
          animation="kacto-es-pulse 3.4s var(--chakra-easings-out) infinite"
          _motionReduce={{ animation: "none", opacity: 0.6 }}
        />
        <Box
          position="absolute"
          inset={art.inset}
          animation="kacto-spin 10s linear infinite"
          {...STILL}
        >
          <Box
            position="absolute"
            top="-3px"
            left="50%"
            ms="-3px"
            boxSize="6px"
            borderRadius="full"
            bg="brand.solid"
            boxShadow="0 0 0 3px {colors.brand.muted}, 0 0 12px {colors.brand.focusRing}"
          />
          <Box
            position="absolute"
            bottom="10%"
            left="5%"
            boxSize="4px"
            borderRadius="full"
            bg="border.strong"
          />
          <Box
            position="absolute"
            top="34%"
            right="-3px"
            boxSize="5px"
            borderRadius="full"
            bg="status.warning.fg"
            boxShadow="0 0 0 3px {colors.status.warning.bg}"
          />
        </Box>
        <Flex
          position="relative"
          overflow="hidden"
          align="center"
          justify="center"
          boxSize={art.tile}
          borderRadius={art.radius}
          bgImage="linear-gradient(180deg, {colors.bg.surface}, {colors.bg.hover})"
          boxShadow="shadow.emptyTile"
          color="text.brand"
          animation="kacto-es-float 4.4s ease-in-out infinite"
          {...STILL}
          _after={{
            content: '""',
            position: "absolute",
            inset: "-20%",
            bgImage:
              "linear-gradient(115deg, transparent 40%, {colors.bg.shine} 50%, transparent 60%)",
            transform: "translateX(-120%)",
            animation: "kacto-es-shine 5.5s ease-in-out infinite",
            pointerEvents: "none",
            _motionReduce: { animation: "none", display: "none" },
          }}
        >
          <Icon boxSize={art.icon} position="relative">
            <IconComponent />
          </Icon>
        </Flex>
      </Flex>
      <Text
        textStyle={compact ? "label" : "title"}
        color={compact ? "text.muted" : "text.primary"}
        {...riseIn(2 * MOTION.stagger)}
        {...STILL}
      >
        {title}
      </Text>
      {description && (
        <Text
          textStyle={compact ? "caption" : "body"}
          color="text.muted"
          maxW="340px"
          mt="1.5"
          lineHeight="1.55"
          {...riseIn(4 * MOTION.stagger)}
          {...STILL}
        >
          {description}
        </Text>
      )}
      {actionLabel && onAction ? (
        <Flex
          align="center"
          justify="center"
          wrap="wrap"
          gap={2}
          mt={isSmall ? 3 : "4.5"}
          {...riseIn(6 * MOTION.stagger)}
          {...STILL}
        >
          {/* A filter that matched nothing (`sm`) gets the small outline action
              ("Limpar filtros"); an empty list gets the primary one. */}
          <Button
            type="button"
            data-cy="empty-state-action"
            size={isSmall ? "xs" : "sm"}
            variant={isSmall ? "outline" : "solid"}
            disabled={actionDisabled}
            onClick={onAction}
          >
            {actionLabel}
          </Button>
          {secondaryActionLabel && onSecondaryAction ? (
            <Button
              size={isSmall ? "xs" : "sm"}
              type="button"
              variant="ghost"
              onClick={onSecondaryAction}
            >
              {secondaryActionLabel}
            </Button>
          ) : null}
        </Flex>
      ) : null}
    </VStack>
  );
}

export const EmptyState = memo(EmptyStateComponent);

/** Filtered lists with no more specific guidance share the same recovery. */
export function SearchEmptyState({
  title,
  onClear,
  size = "sm",
}: {
  title: string;
  onClear: () => void;
  size?: "xs" | "sm";
}) {
  const { t } = useTranslation("common");
  return (
    <EmptyState
      icon={FiSearch}
      size={size}
      title={title}
      description={t("filter.noResultsHint")}
      actionLabel={t("filter.clear")}
      onAction={onClear}
    />
  );
}
