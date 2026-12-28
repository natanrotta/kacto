import { useCallback, useState } from "react";

/** A selection belongs to the current filter and order. */
export function useBoardSelection(scope: string) {
  const [selectionScope, setSelectionScope] = useState(scope);
  const [selected, setSelected] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  if (selectionScope !== scope) {
    setSelectionScope(scope);
    setSelected(new Set());
  }
  const toggleSelection = useCallback(
    (ids: string[]) =>
      setSelected((current) => {
        const next = new Set(current);
        const remove = ids.every((id) => next.has(id));
        for (const id of ids) {
          if (remove) next.delete(id);
          else next.add(id);
        }
        return next;
      }),
    [],
  );
  const finishSelection = useCallback(
    (ids: string[]) =>
      setSelected((current) => {
        const done = new Set(ids);
        return new Set([...current].filter((id) => !done.has(id)));
      }),
    [],
  );
  const clearSelection = useCallback(() => setSelected(new Set()), []);
  return { selected, toggleSelection, finishSelection, clearSelection };
}
