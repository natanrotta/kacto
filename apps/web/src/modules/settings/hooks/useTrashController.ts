import { useCallback, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useBreakpointValue } from "@chakra-ui/react";
import { useTranslation } from "react-i18next";
import {
  TRASH_ENTITIES,
  canViewTrash,
  type TrashEntity,
  type PlatformFeature,
  type TrashItemDTO,
  type TrashRefDTO,
} from "@kacto/shared-types";
import { useDebounce } from "@/shared/hooks/useDebounce";
import { dayRangeOf } from "@/shared/utils/date/dayRange";
import { useNotify } from "@/shared/hooks/useNotify";
import { useTrash } from "../application/queries/useTrash";
import { useRestoreTrash } from "../application/mutations/useRestoreTrash";
import { canRestore, canSelect, trashKey, trashRef } from "../domain/trash";

export type TrashProps = {
  openTeam: () => void;
  scope: string;
  features: readonly PlatformFeature[];
};

type RestoreChoice =
  | { kind: "row"; item: TrashItemDTO }
  | { kind: "selection"; items: TrashItemDTO[] };

function toggleKey(current: Set<string>, item: TrashRefDTO) {
  const next = new Set(current);
  if (!next.delete(trashKey(item))) next.add(trashKey(item));
  return next;
}

export function useTrashController({ scope, features, openTeam }: TrashProps) {
  const { t } = useTranslation("settings");
  const { showSuccess, showWarning } = useNotify();
  const compact = useBreakpointValue({ base: true, md: false });
  const kinds = TRASH_ENTITIES.filter((kind) => canViewTrash(features, kind));
  const [entity, setEntity] = useState<TrashEntity>(kinds[0]);
  const [search, setSearch] = useState("");
  const debounced = useDebounce(search.trim(), 250);
  const term = search.trim() ? debounced : "";
  const searching = term !== search.trim();
  const [days, setDays] = useState<{ from: string | null; to: string | null }>({
    from: null,
    to: null,
  });
  const range = dayRangeOf(days.from, days.to ?? days.from);
  const [keys, setKeys] = useState(new Set<string>());
  const [choice, setChoice] = useState<RestoreChoice | null>(null);
  const [skipped, skip] = useState(new Set<string>());
  const [name, rename] = useState("");
  const [completed, setCompleted] = useState(0);
  const sending = useRef<AbortController | null>(null);
  // A retry from the selection bar may have just one row. Only row menus include dependents.
  const single = choice?.kind === "row" ? choice.item : null;
  const targets =
    choice?.kind === "selection" ? choice.items : single ? [single] : [];
  const filters = {
    entity,
    ...(term && { search: term }),
    ...(range.from && { from: range.from }),
    ...(range.to && { to: range.to }),
  };
  const { list, preview } = useTrash(
    scope,
    filters,
    single ? trashRef(single) : null,
  );
  const restore = useRestoreTrash(scope, entity);
  useLayoutEffect(() => () => sending.current?.abort(), [scope]);

  const rows = useMemo(
    () => list.data?.pages.flatMap((page) => page.items) ?? [],
    [list.data],
  );
  const eligible = rows.filter(canSelect);
  const selected = eligible.filter((item) => keys.has(trashKey(item)));
  const all = eligible.length > 0 && selected.length === eligible.length;
  const clear = useCallback(() => setKeys(new Set()), []);
  const changeSearch = (value: string) => {
    clear();
    setSearch(value);
  };
  const changeDays = (from: string, to: string) => {
    clear();
    setDays({ from: from || null, to: to || null });
  };
  const clearDays = () => changeDays("", "");
  const resetFilters = () => {
    setSearch("");
    clearDays();
  };
  const change = (value: TrashEntity) => {
    if (value === entity || !kinds.includes(value)) return;
    clear();
    setEntity(value);
  };
  const choose = (next: RestoreChoice | null) => {
    if (sending.current) return;
    rename("");
    skip(new Set());
    setCompleted(0);
    restore.reset();
    setChoice(next);
  };
  const checked = (item: TrashItemDTO) =>
    !item.conflict && !skipped.has(trashKey(item));
  const canConfirm = single
    ? canRestore(single) &&
      preview.isSuccess &&
      !preview.isFetching &&
      (!single.conflict || !!name.trim())
    : targets.length > 0 && targets.every(canSelect);
  const confirm = () => {
    if (!canConfirm || sending.current || restore.isError) return;
    const request = new AbortController();
    sending.current = request;
    const requests = targets.map((item) => ({
      target: trashRef(item),
      dependents: single
        ? (preview.data ?? []).filter(checked).map(trashRef)
        : [],
      ...(single && name.trim() ? { name: name.trim() } : {}),
    }));
    restore.mutate(
      { requests, signal: request.signal, onProgress: setCompleted },
      {
        onSuccess: (remaining) => {
          setChoice(null);
          const restored = new Set(targets.map(trashKey));
          for (const { target } of remaining) restored.delete(trashKey(target));
          setKeys(
            (old) => new Set([...old].filter((key) => !restored.has(key))),
          );
          if (remaining.length) {
            showWarning(
              t("trash.partial", {
                done: restored.size,
                total: targets.length,
              }),
            );
          } else {
            showSuccess(t("trash.restored"));
          }
        },
        onSettled: () => {
          sending.current = null;
        },
      },
    );
  };
  return {
    t,
    compact,
    search,
    refreshing: searching || list.isPlaceholderData,
    tableKey: JSON.stringify(filters),
    changeSearch,
    days,
    changeDays,
    clearDays,
    filtered: Boolean(term || days.from || days.to),
    resetFilters,
    openTeam,
    options: kinds.map((value) => ({ value, label: t("trash." + value) })),
    entity,
    change,
    list,
    rows,
    selected,
    all,
    clear,
    keys,
    toggleRow: (item: TrashItemDTO) =>
      setKeys((current) => toggleKey(current, item)),
    toggleAll: () => setKeys(all ? new Set() : new Set(eligible.map(trashKey))),
    hasEligible: eligible.length > 0,
    choose,
    targets,
    single,
    preview,
    restore,
    completed,
    toggle: (item: TrashRefDTO) => skip((current) => toggleKey(current, item)),
    checked,
    confirm,
    canConfirm,
    name,
    rename,
  };
}

export type TrashView = ReturnType<typeof useTrashController>;
