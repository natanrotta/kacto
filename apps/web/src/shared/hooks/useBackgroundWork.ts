import { createContext, useContext, useEffect, useId } from "react";

export type WorkSummary = { title: string; count: number; active: number };
type Publish = (id: string, work: WorkSummary | null) => void;
// Transfer focus to the next overlay once the operations popover has exited.
type OpenAfterClose = (open: () => void) => void;
export const AfterWorkCloseContext = createContext<OpenAfterClose>((open) =>
  open(),
);
export const useAfterWorkClose = () => useContext(AfterWorkCloseContext);

export const BackgroundWorkContext = createContext<Publish | null>(null);

/** Widgets keep their own queries and permissions. Only the visible label
 * and counts belong to the common footer, never account data. */
export function useBackgroundWork(
  title: string,
  count: number,
  active: number,
) {
  const id = useId();
  const publish = useContext(BackgroundWorkContext);
  useEffect(() => {
    if (!publish || !count) return;
    publish(id, { title, count, active });
    return () => publish(id, null);
  }, [publish, id, title, count, active]);
  return !!publish;
}

export function preparedPercent(done: number, total: number) {
  return total > 0 && done >= 0 && done < total
    ? Math.floor((done * 100) / total)
    : null;
}
