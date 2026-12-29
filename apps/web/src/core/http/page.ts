import {
  PAGE_MEDIA_TYPE,
  type CursorPage,
  type NumberedPage,
} from "@pingo/shared-types";
export const pageHeaders = { Accept: PAGE_MEDIA_TYPE };

// Servers and dashboard bundles roll out independently. Domain caches keep
// their existing collection names so live updates use the same shape.
export function cursorPage<T extends { nextCursor: string | null }>(
  key: keyof T,
) {
  return (value: T | CursorPage<unknown>): T => {
    if (!("items" in value) || !("meta" in value)) return value as T;
    const { items, meta, ...extra } = value as CursorPage<unknown>;
    return { ...extra, [key]: items, nextCursor: meta.nextCursor } as T;
  };
}

export function numberedPage<T>(
  value:
    | NumberedPage<T>
    | { data: T[]; meta: Omit<NumberedPage<T>["meta"], "mode"> },
) {
  if ("data" in value) return value;
  return { data: value.items, meta: value.meta };
}
