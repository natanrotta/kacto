import { Button, Flex, Text } from "@chakra-ui/react";

export interface PaginationProps {
  page: number;
  previousLabel: string;
  nextLabel: string;
  onChange: (page: number) => void;
  disabled?: boolean;
}
type Range =
  | { totalPages: number; hasNext?: never }
  | { hasNext: boolean; totalPages?: never };
export function Pagination({
  page,
  previousLabel,
  nextLabel,
  onChange,
  disabled = false,
  totalPages,
  hasNext,
}: PaginationProps & Range) {
  return (
    <Flex gap="3" justify="end" align="center">
      <Button
        size="xs"
        variant="outline"
        disabled={disabled || page <= 1}
        onClick={() => onChange(page - 1)}
      >
        {previousLabel}
      </Button>
      <Text fontSize="sm" aria-live="polite" aria-current="page">
        {page}
      </Text>
      <Button
        size="xs"
        variant="outline"
        disabled={
          disabled || !(totalPages == null ? hasNext : page < totalPages)
        }
        onClick={() => onChange(page + 1)}
      >
        {nextLabel}
      </Button>
    </Flex>
  );
}
