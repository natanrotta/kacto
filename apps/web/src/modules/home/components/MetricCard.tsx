import { memo, useId } from "react";
import { Box, chakra, Flex, Icon, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import type { IconType } from "@/design-system/foundations/icons";
import { RingProgress } from "@/design-system/feedback/RingProgress";
import { Panel } from "@/design-system/layout/Panel";

const CardLink = chakra(Link);

interface Props {
  label: string;
  icon: IconType;
  to: string;
  series?: number[];
  rate?: number | null;
  detail: string;
  color: string;
}

export const MetricCard = memo(function MetricCard({
  label,
  icon: Glyph,
  to,
  series,
  rate,
  detail,
  color,
}: Props) {
  const { i18n } = useTranslation();
  const total = series?.reduce((sum, n) => sum + n, 0);
  const value =
    rate == null
      ? (total?.toLocaleString(i18n.language) ?? "—")
      : rate.toLocaleString(i18n.language, {
          style: "percent",
          maximumFractionDigits: 1,
        });
  return (
    <CardLink
      flex={{ base: "1 1 40%", md: "1 1 40%", lg: "1 1 0%" }}
      to={to}
      borderRadius="2xl"
      minW={0}
      focusRing="outside"
      _motionSafe={{
        transition:
          "transform var(--chakra-durations-fast) var(--chakra-easings-soft)",
        _hover: { transform: "translateY(-2px)" },
        _active: { transform: "scale(0.99)" },
      }}
    >
      <Panel
        p={{ base: 4, lg: 5, "2xl": 6 }}
        gap={{ base: 2, md: 4 }}
        h="full"
        transition="border-color 150ms"
        _hover={{ borderColor: "border.strong" }}
      >
        <Flex align="center" gap="2" color="text.secondary">
          <Icon boxSize="4" color="text.muted">
            <Glyph />
          </Icon>
          <Text fontSize="sm" fontWeight="medium">
            {label}
          </Text>
        </Flex>
        <Flex align="center" gap="2" justify="space-between">
          <Box minW={0}>
            <Text
              fontSize={{ base: "2xl", md: "4xl" }}
              fontWeight="semibold"
              letterSpacing="tight"
              lineHeight="1.15"
              color="text.primary"
              overflowWrap="anywhere"
            >
              {value}
            </Text>
            <Text
              fontSize="sm"
              color="text.muted"
              mt="1"
              overflowWrap="anywhere"
            >
              {detail}
            </Text>
          </Box>
          {series && series.length > 1 && !!total && (
            <Sparkline values={series} color={color} />
          )}
          {rate != null && (
            <Box hideBelow="xl" css={{ "& svg": { boxSize: "10" } }}>
              <RingProgress ariaLabel={label} value={rate} tone="success" />
            </Box>
          )}
        </Flex>
      </Panel>
    </CardLink>
  );
});

// A common zero baseline keeps a stable series flat. The path passes through
// the actual day values, with horizontal tangents so it never overshoots.
export function Sparkline({
  values,
  color,
}: {
  values: number[];
  color: string;
}) {
  const id = useId();
  const max = Math.max(...values);
  const step = 116 / Math.max(1, values.length - 1);
  const y = (n: number) => 42 - (n / max) * 37;
  let path = `M2 ${y(values[0])}`;
  for (let i = 1; i < values.length; i++) {
    const x = 2 + i * step;
    const mid = x - step / 2;
    path += ` C${mid} ${y(values[i - 1])} ${mid} ${y(values[i])} ${x} ${y(values[i])}`;
  }
  return (
    <Box
      asChild
      color={color}
      hideBelow="md"
      w="36%"
      maxW="112px"
      flexShrink={0}
      aria-hidden
    >
      <svg viewBox="0 0 120 50" fill="none">
        <defs>
          <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
            <stop stopColor="currentColor" stopOpacity=".17" />
            <stop offset="1" stopColor="currentColor" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={path + " V50 H2 Z"} fill={`url(#${id})`} />
        <path
          d={path}
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </Box>
  );
}
