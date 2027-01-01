import { Box, Flex, Icon } from "@chakra-ui/react";
import { StatusDot } from "@/design-system/data/StatusBadge";
import type { IconType } from "@/design-system/foundations/icons";

interface NavCountProps {
  icon: IconType;
  count: number;
  isActive?: boolean;
}

/** The link announces the exact count. The dot never moves the icon. */
export function NavCount({ icon: ItemIcon, count, isActive }: NavCountProps) {
  return (
    <Flex aria-hidden position="relative">
      <Icon boxSize="19px" strokeWidth={1.7}>
        <ItemIcon />
      </Icon>
      {count > 0 && (
        <Box
          data-cy="nav-count"
          position="absolute"
          top="-1"
          right="-1"
          display="flex"
        >
          {isActive ? (
            <StatusDot tone="success" />
          ) : (
            <StatusDot color="bg.nav-dot" ringColor="bg.rail" />
          )}
        </Box>
      )}
    </Flex>
  );
}
