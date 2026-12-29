import {
  PAGE_SIZE,
  type AssigneeDTO,
  type CursorPage,
} from "@pingo/shared-types";
import {
  decodeLabelCursor,
  encodeLabelCursor,
  type LabelPosition,
} from "./label-cursor";
import { cursorScope, scopedCursor } from "./page-cursor";
import type { PageQuery } from "./created-page";
import { BadRequestError } from "@shared/error";

type Kind = AssigneeDTO["type"];
export type AssigneeQuery = PageQuery & {
  kind?: Kind | undefined;
  id?: string | undefined;
};
export interface AssigneeWindow {
  take: number;
  kind?: Kind | undefined;
  id?: string | undefined;
  after?: LabelPosition & { type: Kind };
}

export async function assigneePage<
  T extends Pick<AssigneeDTO, "id" | "type" | "name">,
>(
  scope: unknown[],
  { limit = PAGE_SIZE, cursor, kind, id }: AssigneeQuery,
  read: (win: AssigneeWindow) => Promise<T[]>,
): Promise<CursorPage<T>> {
  const pos = scopedCursor(cursorScope("assignees", ...scope, kind));
  const win: AssigneeWindow = { kind, id, take: id ? 1 : limit + 1 };
  if (cursor) {
    const [type, encoded, ...extra] = pos.decode(cursor).split(".");
    if (
      !encoded ||
      extra.length ||
      (type !== "user" && type !== "agent") ||
      (kind && kind !== type)
    )
      throw new BadRequestError("Invalid assignee cursor");
    win.after = { type, ...decodeLabelCursor(encoded) };
  }
  const rows = await read(win);
  const items = rows.slice(0, limit);
  const last = items.at(-1);
  const nextCursor =
    last && rows.length > limit
      ? pos.encode(
          last.type +
            "." +
            encodeLabelCursor({ label: last.name, id: last.id }),
        )
      : null;
  return { items, meta: { mode: "cursor", limit, nextCursor } };
}
