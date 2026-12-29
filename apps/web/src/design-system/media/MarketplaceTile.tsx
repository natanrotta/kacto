import { Box } from "@chakra-ui/react";
import storefront from "@/assets/marketplace/storefront.svg";

export function MarketplaceTile({ compact = false }: { compact?: boolean }) {
  return (
    <Box
      aria-hidden
      data-cy="marketplace-tile"
      flexShrink={0}
      boxSize={compact ? "28px" : "36px"}
    >
      <img src={storefront} alt="" width="100%" height="100%" />
    </Box>
  );
}
