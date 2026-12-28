import { memo, useId } from "react";
import { Box, chakra, Flex, Icon, Text } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { FiArrowUpRight, type IconType } from "@/shared/components/icons";
import { Panel } from "@/shared/components/ui/Panel";

const CardLink = chakra(Link);

interface Props {
  label: string;
  icon: IconType;
  to: string;
  series: number[];
  detail: string;
  color: string;
}

export const MetricCard = memo(function MetricCard({
  label,
  icon: Glyph,
  to,
  series,
  detail,
  color,
}: Props) {
  const { i18n } = useTranslation();
  const total = series.reduce((sum, n) => sum + n, 0);
  return (
    <CardLink to={to} borderRadius="2xl" minW={0} focusRing="outside">
      <Panel
        p={{ base: 4, md: 5 }}
        gap={{ base: 2, md: 4 }}
        h="full"
        transition="border-color 150ms"
        _hover={{ borderColor: "border.strong" }}
      >
        <Flex align="center" gap="2" color="text.secondary">
          <Icon boxSize="4" color={color}>
            <Glyph />
          </Icon>
          <Text fontSize="sm" fontWeight="medium">
            {label}
          </Text>
          <Icon ml="auto" boxSize="4" color="text.muted">
            <FiArrowUpRight />
          </Icon>
        </Flex>
        <Flex align="center" gap="2" justify="space-between">
          <Box minW={0}>
            <Text
              fontSize="4xl"
              fontWeight="semibold"
              letterSpacing="tight"
              lineHeight="1.15"
              color="text.primary"
              overflowWrap="anywhere"
            >
              {total.toLocaleString(i18n.language)}
            </Text>
            <Text fontSize="sm" color="text.muted" mt="1">
              {detail}
            </Text>
          </Box>
          {total > 0 && <Sparkline values={series} color={color} />}
        </Flex>
      </Panel>
    </CardLink>
  );
});

// A common zero baseline keeps a stable series flat. The path passes through
// the actual day values, with horizontal tangents so it never overshoots.
function Sparkline({ values, color }: { values: number[]; color: string }) {
  const id = useId();
  const max = Math.max(...values);
  const step = 116 / (values.length - 1);
  const y = (n: number) => 42 - (n / max) * 37;
  let path = `M2 ${y(values[0])}`;
  for (let i = 1; i < values.length; i++) {
    const x = 2 + i * step;
    const mid = x - step / 2;
    path += ` C${mid} ${y(values[i - 1])} ${mid} ${y(values[i])} ${x} ${y(values[i])}`;
  }
  return (
    <Box asChild color={color} w="38%" maxW="128px" aria-hidden>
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
