import { brandGradient } from "@kacto/theme";
import { memo } from "react";
import { Flex, Icon } from "@chakra-ui/react";
import type { IconType } from "@/design-system/foundations/icons";

interface PageIconTileProps {
  icon: IconType;
}

/** A raised accent tile. The adjacent heading supplies the accessible name. */
export const PageIconTile = memo(function PageIconTile({
  icon: TileIcon,
}: PageIconTileProps) {
  return (
    <Flex
      aria-hidden
      data-cy="page-icon-tile"
      align="center"
      justify="center"
      boxSize={9}
      flexShrink={0}
      me="0.5"
      borderRadius="10px"
      bg="bg.brand.solid"
      bgImage={brandGradient}
      boxShadow="shadow.tile"
      color="text.onBrand"
    >
      <Icon boxSize="18px" strokeWidth={1.9}>
        <TileIcon />
      </Icon>
    </Flex>
  );
});
