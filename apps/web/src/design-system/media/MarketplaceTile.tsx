import { Center, Icon } from "@chakra-ui/react";
import { FiStore } from "@/design-system/foundations/icons";

export function MarketplaceTile({ compact = false }: { compact?: boolean }) {
  return (
    <Center
      aria-hidden
      data-cy="marketplace-tile"
      flexShrink={0}
      boxSize={compact ? "28px" : "36px"}
      bg="bg.brand.solid"
      bgImage="radial-gradient(100% 85% at 25% 0%, {colors.bg.brand.sheen}, transparent), linear-gradient(145deg, {colors.bg.brand.from}, {colors.bg.brand.solid} 55%, {colors.bg.brand.to})"
      boxShadow="shadow.tile"
      _motionSafe={{
        transition: "transform 180ms ease",
        _hover: { transform: "translateY(-2px) scale(1.05)" },
      }}
      color="text.onBrand"
      borderRadius={compact ? "9px" : "12px"}
    >
      <Icon boxSize={compact ? "17px" : "20px"} strokeWidth={2}>
        <FiStore />
      </Icon>
    </Center>
  );
}
