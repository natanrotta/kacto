import type { ComponentProps, ReactNode } from "react";
import { Box, Flex } from "@chakra-ui/react";
import { FilterBar } from "@/design-system/navigation/FilterBar";

type SearchProps = Pick<
  ComponentProps<typeof FilterBar>,
  | "searchValue"
  | "onSearchChange"
  | "searchPlaceholder"
  | "searchLabel"
  | "maxLength"
>;

type PanelToolbarProps = { children?: ReactNode; layout?: ReactNode } & (
  | SearchProps
  | { searchValue?: never; onSearchChange?: never; children: ReactNode }
);

/** Search and filters stay together above the results, inside their panel. */
export function PanelToolbar({
  children,
  layout,
  ...search
}: PanelToolbarProps) {
  return (
    <Flex
      align="center"
      wrap="wrap"
      gap="2"
      px="4"
      py="3"
      borderBottomWidth="1px"
      borderColor="border.subtle"
      data-cy="panel-toolbar"
    >
      {search.searchValue !== undefined && (
        <Box role="search" w={{ base: "full", md: "260px" }} minW="0">
          <FilterBar size="sm" {...search} />
        </Box>
      )}
      {children}
      {layout && (
        <Box ms="auto" maxW="full">
          {layout}
        </Box>
      )}
    </Flex>
  );
}
