import { useTableFocus } from "./useTableFocus";
import {
  useCallback,
  useMemo,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import { useTranslation } from "react-i18next";

export interface DataTableColumn<Row> {
  key: string;
  header: ReactNode;
  /** A CSS grid track: `minmax(0, 1fr)`, `120px`. Defaults to `minmax(0, 1fr)`.
   *  Never one sized by content (`auto`, `max-content`): every row is its own
   *  grid, so the header and each row would size it apart. */
  width?: string;
  align?: "start" | "end" | "center";
  render: (row: Row) => ReactNode;
}

/** A titled run of rows (`.glabel`): the table split by a category. */
export interface DataTableGroup<Row> {
  key: string;
  /** The text of the label band, also the name of the group. */
  label: string;
  /** A 14px glyph or logo before the label. */
  icon?: ReactNode;
  rows: Row[];
}

export interface DataTableProps<Row> {
  columns: DataTableColumn<Row>[];
  rows: Row[];
  /** Draws the rows split under labels instead of `rows` (which then only
   *  decides whether the table is empty). */
  groups?: DataTableGroup<Row>[];
  getRowId: (row: Row) => string;
  /** The accessible name of the table. */
  ariaLabel: string;
  /** Makes a row a button: click, Enter or Space. */
  onRowClick?: (row: Row) => void;
  /** Mouse over or keyboard focus on a row: warm what it opens. */
  onRowHover?: (row: Row) => void;
  /** The row drawn as selected (an ink bar on its left edge). A screen reader
   *  hears "Selecionado" in its first cell: `aria-selected` is not allowed on
   *  a row of a `table` (only of a `grid`). */
  selectedId?: string | null;
  /** Actions that appear on hover and keyboard focus, at the end of the row. */
  renderRowActions?: (row: Row) => ReactNode;
  /** The width of the actions column. Fixed, not `auto`: every row is its own
   *  grid, so a track sized by its content would differ between the header
   *  (empty) and the rows (the buttons) and shift every column. Defaults to
   *  one small icon button (`ActionMenu`). */
  actionsWidth?: string;
  /** Row height (`.tr`). */
  rowHeight?: string;
  virtualize?: boolean;
  /** Shown instead of the rows when there is none. */
  empty?: ReactNode;
  /** After the last row, inside the scroll: the "load more" of a long list
   *  (a sentinel that loads the next page as it comes into view). */
  footer?: ReactNode;
  /** Below this width the table scrolls sideways instead of squeezing its
   *  columns (a phone). */
  minWidth?: string;
}
export function useDataTable<Row>({
  columns,
  rows,
  groups,
  getRowId,
  ariaLabel,
  onRowClick,
  onRowHover,
  selectedId,
  renderRowActions,
  actionsWidth = "32px",
  virtualize = true,
  rowHeight = "52px",
  empty,
  footer,
  minWidth,
}: DataTableProps<Row>) {
  const { t } = useTranslation("common");
  const [viewport, setViewport] = useState<HTMLDivElement | null>(null);
  const windowed = virtualize && rows.length > 100;
  type Entry =
    | { kind: "header"; group: DataTableGroup<Row> }
    | { kind: "row"; row: Row; label?: string };
  const items = useMemo<Entry[]>(() => {
    if (!windowed) return [];
    if (!groups) return rows.map((row) => ({ kind: "row", row }));
    const entries: Entry[] = [];
    for (const group of groups) {
      entries.push({ kind: "header", group });
      for (const row of group.rows)
        entries.push({ kind: "row", row, label: group.label });
    }
    return entries;
  }, [groups, rows, windowed]);
  const indexOf = useCallback(
    (id: string) =>
      windowed
        ? items.findIndex((e) => e.kind === "row" && getRowId(e.row) === id)
        : rows.findIndex((r) => getRowId(r) === id),
    [windowed, items, rows, getRowId],
  );
  const { scroller, focused } = useTableFocus(viewport, windowed, indexOf);
  const template = [
    ...columns.map((column) => column.width ?? "minmax(0, 1fr)"),
    ...(renderRowActions ? [actionsWidth] : []),
  ].join(" ");

  const gridRow = {
    display: "grid",
    gridTemplateColumns: template,
    alignItems: "center",
    gap: "4",
    px: "5",
    minW: minWidth,
  } as const;

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>, row: Row) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onRowClick?.(row);
    }
  };
  return {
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
    setViewport,
    scroller,
    focused,
    windowed,
    items,
    gridRow,
    handleKeyDown,
  };
}
