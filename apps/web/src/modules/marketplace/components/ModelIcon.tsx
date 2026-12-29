import { Flex } from "@chakra-ui/react";
import type { MarketplaceKind } from "@kacto/shared-types";
import { KIND_ICONS } from "@/modules/marketplace/utils/kindIcons";

const TINTS = {
  kits: "agent.1",
  pipeline: "agent.0",
  agents: "agent.6",
  emails: "agent.2",
  tags: "agent.4",
  lostReasons: "agent.3",
  customFields: "agent.5",
} satisfies Record<MarketplaceKind, string>;

export function ModelIcon({
  kind,
  compact,
}: {
  kind: MarketplaceKind;
  compact?: boolean;
}) {
  const Icon = KIND_ICONS[kind];
  return (
    <Flex
      aria-hidden
      align="center"
      justify="center"
      flexShrink="0"
      boxSize={compact ? "38px" : "46px"}
      borderRadius={compact ? "11px" : "14px"}
      color="text.rail-hover"
      bg={TINTS[kind]}
      bgImage="radial-gradient(110% 95% at 20% 0%, {colors.bg.brand.sheen}, transparent), linear-gradient(175deg, transparent 50%, color-mix(in srgb, {colors.bg.backdrop} 16%, transparent))"
      boxShadow="inset 0 0 0 1px {colors.border.rail-strong}, inset 0 2px 2px {colors.bg.brand.sheen}, 0 2px 4px color-mix(in srgb, {colors.bg.backdrop} 16%, transparent)"
      fontSize={compact ? "2xl" : "3xl"}
    >
      <Icon strokeWidth={1.8} />
    </Flex>
  );
}
