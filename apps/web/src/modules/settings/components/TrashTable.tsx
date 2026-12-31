import { useMemo, type ReactNode } from "react";
import type { TrashItemDTO } from "@kacto/shared-types";
import { Box, Text } from "@chakra-ui/react";
import { ActionMenu } from "@/design-system/actions/ActionMenu";
import {
  DataTable,
  type DataTableColumn,
} from "@/design-system/data/DataTable";
import { FiRotateCcw, FiUsers } from "@/design-system/foundations/icons";
import { rowMenuPlacement } from "@/design-system/overlays/menuPlacement";
import { Checkbox } from "@/design-system/primitives/checkbox";
import { formatDateTime } from "@/shared/utils/date/date";
import { canRestore, canSelect, trashKey } from "../domain/trash";
import type { TrashView } from "../hooks/useTrashController";

export function TrashTable({
  view,
  footer,
}: {
  view: TrashView;
  footer: ReactNode;
}) {
  const {
    t,
    rows,
    selected,
    all,
    keys,
    toggleRow,
    toggleAll,
    hasEligible,
    compact,
    refreshing,
    entity,
    openTeam,
    choose,
  } = view;
  const indexes = useMemo(
    () => new Map(rows.map((row, index) => [row, index])),
    [rows],
  );
  const columns: DataTableColumn<TrashItemDTO>[] = [];
  if (entity !== "member") {
    columns.push({
      key: "select",
      width: "20px",
      header: (
        <Checkbox
          size="sm"
          colorPalette="brand"
          checked={all || (selected.length ? "indeterminate" : false)}
          disabled={refreshing || !hasEligible}
          onCheckedChange={toggleAll}
          inputProps={{ "aria-label": t("trash.selectAll") }}
        />
      ),
      render: (item) => (
        <Checkbox
          size="sm"
          colorPalette="brand"
          checked={canSelect(item) && keys.has(trashKey(item))}
          disabled={refreshing || !canSelect(item)}
          onCheckedChange={() => toggleRow(item)}
          inputProps={{ "aria-label": t("trash.select", { name: item.label }) }}
        />
      ),
    });
  }
  columns.push({
    key: "item",
    header: t("trash.item"),
    width: "minmax(0, 1.6fr)",
    render: (item) => (
      <Box py="3" minW="0" overflowWrap="anywhere">
        <Text fontWeight="medium">{item.label}</Text>
        {compact && (
          <Text color="text.muted" fontSize="xs">
            {t("trash.deletedAt")} {formatDateTime(item.deletedAt)}
            <br />
            {t("trash.expires", { date: formatDateTime(item.expiresAt) })}
          </Text>
        )}
        {item.entity === "member" && (
          <Text fontSize="xs" color="text.muted">
            {t("trash.newInvite")}
          </Text>
        )}
        {item.conflict && (
          <Text fontSize="xs" color="status.warning.fg">
            {t("trash." + item.conflict)}
          </Text>
        )}
      </Box>
    ),
  });
  if (!compact) {
    columns.push(
      {
        key: "deletedAt",
        header: t("trash.deletedAt"),
        render: (item) => (
          <Text textStyle="numeric" color="text.secondary">
            {formatDateTime(item.deletedAt)}
          </Text>
        ),
      },
      {
        key: "expiresAt",
        header: t("trash.expiresAt"),
        render: (item) => (
          <Text textStyle="numeric">{formatDateTime(item.expiresAt)}</Text>
        ),
      },
    );
  }
  return (
    <DataTable
      ariaLabel={t("page.nav.trash.label")}
      rows={rows}
      getRowId={trashKey}
      columns={columns}
      footer={footer}
      renderRowActions={(item) => (
        <ActionMenu
          disabled={refreshing}
          triggerLabel={t("common:actions.forItem", { name: item.label })}
          placement={rowMenuPlacement(indexes.get(item) ?? 0, rows.length)}
          items={[
            item.entity === "member"
              ? { label: t("trash.openTeam"), icon: FiUsers, onClick: openTeam }
              : {
                  label: t("trash.restore"),
                  icon: FiRotateCcw,
                  isDisabled: !canRestore(item),
                  onClick: () => choose({ kind: "row", item }),
                },
          ]}
        />
      )}
    />
  );
}
