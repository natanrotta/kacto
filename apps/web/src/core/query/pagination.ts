import type { CursorCollection } from "@kacto/shared-types";

/** Keep directional wire cursors intact. Never request an empty or already visited page. */
export function nextPage<C>(
  page: CursorCollection<unknown, C>,
  seen: readonly (C | null)[],
): C | undefined {
  const cursor = page.nextCursor;
  if (page.items.length === 0 || cursor == null || cursor === "")
    return undefined;
  const matches = (previous: C | null) =>
    typeof cursor === "object"
      ? JSON.stringify(cursor) === JSON.stringify(previous)
      : cursor === previous;
  return seen.some(matches) ? undefined : cursor;
}
