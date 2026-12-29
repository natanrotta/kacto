import { type ReactNode } from "react";
import { Button, chakra, Icon } from "@chakra-ui/react";

import { FiCheck } from "@/design-system/foundations/icons";

import { StatusDot, type StatusTone } from "@/design-system/data/StatusBadge";

export function Choice({
  selected,
  onClick,
  icon,
  children,
}: {
  selected: boolean;
  onClick: () => void;
  icon?: ReactNode;
  children: string;
}) {
  return (
    <Button
      size="sm"
      variant="ghost"
      w="full"
      minH="9"
      justifyContent="start"
      aria-pressed={selected}
      onClick={onClick}
      gap="2.5"
      fontWeight="normal"
      bg={selected ? "bg.brand.subtle" : undefined}
      color={selected ? "text.brand" : "text.primary"}
    >
      {icon && (
        <chakra.span display="inline-flex" aria-hidden>
          {icon}
        </chakra.span>
      )}
      <chakra.span truncate>{children}</chakra.span>
      {selected && (
        <Icon boxSize="4" ms="auto" aria-hidden>
          <FiCheck />
        </Icon>
      )}
    </Button>
  );
}

export function StatusChoice({
  selected,
  tone,
  onClick,
  children,
}: {
  selected: boolean;
  tone: StatusTone;
  onClick: () => void;
  children: string;
}) {
  return (
    <Button
      variant="outline"
      flex="1"
      minW="0"
      minH="9"
      h="auto"
      py="2"
      px="1.5"
      gap="1.5"
      whiteSpace="normal"
      fontSize="xs"
      aria-pressed={selected}
      onClick={onClick}
      borderColor={selected ? "border.brand" : undefined}
      bg={selected ? "bg.brand.subtle" : undefined}
      color={selected ? "text.brand" : "text.primary"}
    >
      <StatusDot tone={tone} />
      {children}
    </Button>
  );
}
