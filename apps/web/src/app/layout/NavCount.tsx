import { Flex, Icon } from "@chakra-ui/react";
import { CountBadge } from "@/design-system/data/CountBadge";
import type { IconType } from "@/design-system/foundations/icons";

interface NavCountProps {
  icon: IconType;
  count: number;
}

/** The link announces the full count, even when the badge reads 99+. */
export function NavCount({ icon: ItemIcon, count }: NavCountProps) {
  return (
    <Flex aria-hidden direction="column" align="center" gap="2px">
      <Icon boxSize="17px" strokeWidth={1.8}>
        <ItemIcon />
      </Icon>
      <CountBadge variant="navigation" count={count} />
    </Flex>
  );
}
