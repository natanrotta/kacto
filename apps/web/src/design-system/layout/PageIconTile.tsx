import { memo } from "react";
import { Flex, Icon } from "@chakra-ui/react";
import type { IconType } from "@/design-system/foundations/icons";

interface PageIconTileProps {
  icon: IconType;
}

/** Decorative glyph beside a page title. */
export const PageIconTile = memo(function PageIconTile({
  icon: TileIcon,
}: PageIconTileProps) {
  return (
    <Flex
      aria-hidden
      data-cy="page-icon-tile"
      position="relative"
      overflow="hidden"
      align="center"
      justify="center"
      boxSize={9}
      flexShrink={0}
      me="0.5"
      borderRadius="10px"
      bg="bg.hover"
      color="text.primary"
    >
      <Icon boxSize="17px" strokeWidth={1.9}>
        <TileIcon />
      </Icon>
    </Flex>
  );
});
