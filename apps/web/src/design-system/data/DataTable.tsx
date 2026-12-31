import { Virtuoso } from "react-virtuoso";

import { Box, chakra, Flex } from "@chakra-ui/react";

import { useDataTable } from "@/design-system/data/useDataTable";
import type { DataTableGroup } from "@/design-system/data/useDataTable";
import type { DataTableProps } from "@/design-system/data/useDataTable";
export type { DataTableColumn } from "@/design-system/data/useDataTable";
export type { DataTableGroup } from "@/design-system/data/useDataTable";

// Extend over the row padding to keep the menu at the visible edge on narrow tables.
const actionCell = {
  position: "sticky",
  insetInlineEnd: "0",
  alignSelf: "stretch",
  marginInlineEnd: "-5",
  paddingInlineEnd: "3",
  borderInlineStartWidth: "1px",
  borderColor: "border.subtle",
} as const;

const ALIGN = {
  start: "flex-start",
  end: "flex-end",
  center: "center",
} as const;

/**
 * The table (`.th` / `.tr`): grid rows split by hairlines under a header band
 * that stays in place while the rows scroll. Give the parent a height (the
 * panel inside a page that never scrolls) and the table scrolls inside it.
 */
export function DataTable<Row>(props: DataTableProps<Row>) {
  const {
    columns,
    rows,
    groups,
    getRowId,
    ariaLabel,
    onRowClick,
    onRowHover,
    selectedId,
    renderRowActions,
    rowHeight,
    empty,
    footer,
    minWidth,
    t,
    viewport,
    attach,
    scroller,
    focused,
    windowed,
    items,
    gridRow,
    handleKeyDown,
  } = useDataTable(props);

  const renderRow = (row: Row, index: number, groupLabel?: string) => {
    const id = getRowId(row);
    const isSelected = id === selectedId;
    return (
      <Box
        key={id}
        role="row"
        aria-rowindex={windowed ? index + 2 : undefined}
        data-cy="data-table-row"
        data-selected={isSelected || undefined}
        tabIndex={onRowClick ? 0 : undefined}
        onClick={onRowClick ? () => onRowClick(row) : undefined}
        onKeyDown={
          onRowClick ? (event) => handleKeyDown(event, row) : undefined
        }
        onMouseEnter={onRowHover ? () => onRowHover(row) : undefined}
        data-row-id={id}
        onFocus={(event) => {
          if (event.target === event.currentTarget) {
            focused.current = id;
            onRowHover?.(row);
          }
        }}
        onBlur={(event) => {
          if (event.relatedTarget) focused.current = null;
        }}
        className="group"
        {...gridRow}
        minH={rowHeight}
        borderBottomWidth="1px"
        borderColor="border.subtle"
        cursor={onRowClick ? "pointer" : undefined}
        bg={isSelected ? "bg.brand.subtle" : undefined}
        boxShadow={
          isSelected ? "inset 2px 0 0 {colors.border.brand}" : undefined
        }
        transition="background-color 120ms ease"
        _hover={{ bg: isSelected ? "bg.brand.subtle" : "bg.muted" }}
        _last={{ borderBottomWidth: 0 }}
        _focusVisible={{
          outline: "2px solid",
          outlineColor: "border.brand",
          outlineOffset: "-2px",
        }}
      >
        {columns.map((column, index) => (
          <Flex
            key={column.key}
            role="cell"
            justify={ALIGN[column.align ?? "start"]}
            align="center"
            minW={0}
            fontSize="sm"
            color="text.primary"
          >
            {groupLabel && index === 0 && (
              <chakra.span srOnly>{groupLabel} · </chakra.span>
            )}
            {isSelected && index === 0 ? (
              <chakra.span srOnly>{`${t("table.selected")}: `}</chakra.span>
            ) : null}
            {column.render(row)}
          </Flex>
        ))}
        {renderRowActions ? (
          <Flex
            role="cell"
            {...actionCell}
            bg={isSelected ? "bg.brand.subtle" : "bg.surface"}
            _groupHover={{ bg: isSelected ? "bg.brand.subtle" : "bg.muted" }}
            transition="background-color 120ms ease"
            align="center"
            justify="flex-end"
            gap="1"
            onClick={(event) => event.stopPropagation()}
          >
            {renderRowActions(row)}
          </Flex>
        ) : null}
      </Box>
    );
  };

  const renderHeader = (group: DataTableGroup<Row>, index?: number) => (
    <Box
      role="row"
      aria-rowindex={index !== undefined ? index + 2 : undefined}
      minW={minWidth}
    >
      <Flex
        role="rowheader"
        align="center"
        gap="2"
        px="5"
        pt="4"
        pb="1.5"
        textStyle="overline"
        color="text.secondary"
      >
        {group.icon ? (
          <chakra.span display="inline-flex" boxSize="3.5" aria-hidden>
            {group.icon}
          </chakra.span>
        ) : null}
        {group.label}
        <chakra.span
          textStyle="numeric"
          fontSize="2xs"
          color="text.muted"
          aria-hidden
        >
          {group.rows.length}
        </chakra.span>
      </Flex>
    </Box>
  );
  return (
    <Box
      ref={attach}
      maxH={windowed ? "75dvh" : undefined}
      aria-rowcount={windowed ? items.length + 1 + (footer ? 1 : 0) : undefined}
      role="table"
      aria-label={ariaLabel}
      data-cy="data-table"
      overflow="auto"
      flex="1"
      minH={0}
      position="relative"
    >
      <Box
        role="row"
        aria-rowindex={windowed ? 1 : undefined}
        {...gridRow}
        position="sticky"
        top={0}
        zIndex={1}
        h="34px"
        bg="bg.sunken"
        borderBottomWidth="1px"
        borderColor="border.subtle"
        fontSize="xs"
        color="text.muted"
      >
        {columns.map((column) => (
          <Flex
            key={column.key}
            role="columnheader"
            justify={ALIGN[column.align ?? "start"]}
            minW={0}
            truncate
          >
            {column.header}
          </Flex>
        ))}
        {renderRowActions ? (
          <Box role="columnheader" aria-hidden {...actionCell} bg="bg.sunken" />
        ) : null}
      </Box>

      {rows.length === 0 && empty ? (
        <Box role="row">
          <Box role="cell">{empty}</Box>
        </Box>
      ) : null}

      {windowed
        ? viewport && (
            <Virtuoso<(typeof items)[number]>
              ref={scroller}
              customScrollParent={viewport}
              data={items}
              increaseViewportBy={350}
              computeItemKey={(_, item) =>
                item.kind === "header"
                  ? "group:" + item.group.key
                  : "row:" + getRowId(item.row)
              }
              itemContent={(index, item) =>
                item.kind === "header"
                  ? renderHeader(item.group, index)
                  : renderRow(item.row, index, item.label)
              }
            />
          )
        : groups
          ? groups.map((group) => (
              <Box
                key={group.key}
                role="rowgroup"
                aria-label={group.label}
                data-cy="data-table-group"
              >
                {renderHeader(group)}
                {group.rows.map((row, index) => renderRow(row, index))}
              </Box>
            ))
          : rows.map((row, index) => renderRow(row, index))}
      {footer ? (
        <Box
          role="row"
          aria-rowindex={windowed ? items.length + 2 : undefined}
          minW={minWidth}
          data-cy="data-table-footer"
        >
          <Box role="cell">{footer}</Box>
        </Box>
      ) : null}
    </Box>
  );
}
