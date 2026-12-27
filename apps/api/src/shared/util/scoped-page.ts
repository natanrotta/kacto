import { z } from "zod";
import { BadRequestError } from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";
import { checkCursorScope } from "./page-cursor";

const invalid = () =>
  new BadRequestError("Invalid cursor", undefined, ErrorCodes.BAD_REQUEST);

export function readPosition(
  scope: string,
  cursor: string | undefined,
  nullable: true,
): { at: Date | null; id: string } | undefined;
export function readPosition(
  scope: string,
  cursor?: string,
): { at: Date; id: string } | undefined;
export function readPosition(scope: string, cursor?: string, nullable = false) {
  if (cursor === undefined) return;
  if (cursor.length > 512 || !/^[A-Za-z0-9_-]+$/.test(cursor)) throw invalid();
  let value: unknown;
  try {
    value = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
  } catch {
    throw invalid();
  }
  const parsed = z
    .tuple([
      z.string().datetime().nullable(),
      z.string().min(1).max(128),
      z.string(),
    ])
    .safeParse(value);
  if (!parsed.success) throw invalid();
  const [at, id, actual] = parsed.data;
  checkCursorScope(scope, actual);
  if (at === null && !nullable) throw invalid();
  return { at: at === null ? null : new Date(at), id };
}

/** A page with one extra row, ordered by an instant and then a unique id. */
export function scopedPage<T extends { id: string }>(
  scope: string,
  rows: T[],
  limit: number,
  instant: (row: T) => string | null,
) {
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  return {
    items,
    nextCursor:
      rows.length > limit && last
        ? Buffer.from(JSON.stringify([instant(last), last.id, scope])).toString(
            "base64url",
          )
        : null,
  };
}
