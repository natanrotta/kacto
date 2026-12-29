import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { Request, Response } from "express";
import { wantsPage } from "../page-response";
import type { CursorPage } from "@pingo/shared-types";
import type { PageQuery } from "@shared/util/created-page";

/** One typed page for current clients. Stream the previous JSON envelope
 * under backpressure until the last older dashboard has been retired. */
export async function cursorList<T>(
  req: Request,
  res: Response,
  read: (query: PageQuery, current: boolean) => Promise<CursorPage<T>>,
  legacy: "array" | "items" | "assignees" | "templates" = "array",
): Promise<Response> {
  const current = wantsPage(req, res);
  const first = await read(
    current ? (req.query as unknown as PageQuery) : {},
    current,
  );
  const extras =
    legacy === "templates" && "sync" in first
      ? { sync: first.sync }
      : legacy === "assignees" && "userId" in first
        ? { userId: first.userId }
        : {};
  if (current || !first.meta.nextCursor) {
    const previous =
      legacy === "array" ? first.items : { ...extras, [legacy]: first.items };
    return res.status(200).json({ ok: true, data: current ? first : previous });
  }
  async function* chunks() {
    const prefix = JSON.stringify(extras).slice(1, -1);
    yield '{"ok":true,"data":' +
      (legacy === "array"
        ? "["
        : "{" + (prefix ? prefix + "," : "") + JSON.stringify(legacy) + ":[");
    let page = first;
    let separator = "";
    for (;;) {
      for (const item of page.items) {
        yield separator + JSON.stringify(item);
        separator = ",";
      }
      const cursor = page.meta.nextCursor;
      if (!cursor || res.destroyed) break;
      page = await read({ cursor }, false);
    }
    yield legacy === "array" ? "]}" : "]}}";
  }
  res.status(200).type("json");
  await pipeline(Readable.from(chunks()), res);
  return res;
}
