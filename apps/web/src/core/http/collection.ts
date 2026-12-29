import type { CursorPage } from "@kacto/shared-types";
import { AppError } from "@/core/errors/AppError";
import { httpClient } from "./httpClient";
import { pageHeaders } from "./page";

// For controls that need the full set (including a remembered selection).
// Only publish a consistent result. Discard a stale partial ordering once.
export async function collection<T extends { id: string }>(
  path: string,
  signal?: AbortSignal,
  append?: (previous: T, next: T) => void,
): Promise<T[]> {
  for (let retry = 0; ; retry++) {
    const entries = new Map<string, T>();
    const seen = new Set<string>();
    let cursor: string | undefined;
    try {
      do {
        signal?.throwIfAborted();
        const page: CursorPage<T> | T[] = await httpClient.get<
          never,
          CursorPage<T> | T[]
        >(path, {
          headers: pageHeaders,
          signal,
          ...(cursor && { params: { cursor } }),
        });
        if (Array.isArray(page)) return page;
        for (const item of page.items) {
          const previous = entries.get(item.id);
          if (previous && append) append(previous, item);
          else entries.set(item.id, item);
        }
        cursor = page.meta.nextCursor ?? undefined;
        if (cursor) {
          if (seen.has(cursor))
            throw new AppError("Repeated pagination cursor");
          seen.add(cursor);
        }
      } while (cursor);
      return [...entries.values()];
    } catch (error) {
      if (
        !cursor ||
        retry ||
        !(error instanceof AppError) ||
        error.statusCode !== 409
      )
        throw error;
    }
  }
}
