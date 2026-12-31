import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { Request, Response } from "express";
import { wantsPage } from "@core/http/page-response";
import type {
  CursorPage,
  PipelineGroupWithPipelinesDTO,
} from "@kacto/shared-types";
import type { PageQuery } from "@shared/util/created-page";

// A legacy group can span any number of pages. Keep its array open on the wire.
export async function navigationResponse(
  req: Request,
  res: Response,
  read: (
    query: PageQuery,
  ) => Promise<CursorPage<PipelineGroupWithPipelinesDTO>>,
) {
  const current = wantsPage(req, res);
  const first = await read(current ? (req.query as unknown as PageQuery) : {});
  if (current || !first.meta.nextCursor)
    return res
      .status(200)
      .json({ ok: true, data: current ? first : first.items });
  async function* chunks() {
    yield '{"ok":true,"data":[';
    let page = first;
    let previous: string | undefined;
    let separator = "";
    for (;;) {
      for (const { pipelines, ...header } of page.items) {
        if (header.id !== previous) {
          if (previous) yield "]},";
          yield JSON.stringify(header).slice(0, -1) + ',"pipelines":[';
          previous = header.id;
          separator = "";
        }
        for (const item of pipelines) {
          yield separator + JSON.stringify(item);
          separator = ",";
        }
      }
      const cursor = page.meta.nextCursor;
      if (!cursor || res.destroyed) break;
      page = await read({ cursor });
    }
    if (previous) yield "]}";
    yield "]}";
  }
  res.status(200).type("json");
  await pipeline(Readable.from(chunks()), res);
  return res;
}
