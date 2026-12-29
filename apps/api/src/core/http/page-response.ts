import type { Request, Response } from "express";
import { PAGE_MEDIA_TYPE, PAGE_SIZE } from "@pingo/shared-types";

export function legacyPosition(req: Request) {
  return req.headers?.accept !== PAGE_MEDIA_TYPE &&
    (req.body?.cursor || req.query?.["cursor"])
    ? { allowLegacyCursor: true }
    : {};
}
export function wantsPage(req: Request, res: Response) {
  res.vary?.("Accept");
  if (req.headers?.accept !== PAGE_MEDIA_TYPE) return false;
  res.type(PAGE_MEDIA_TYPE);
  return true;
}

/** Existing clients can continue to request the resource-specific shape. */
export function cursorResponse<T extends { nextCursor: string | null }>(
  req: Request,
  res: Response,
  data: T,
  collection: keyof T,
) {
  if (!wantsPage(req, res)) return res.status(200).json({ ok: true, data });
  const { [collection]: items, nextCursor, ...extra } = data;
  const limit = Number(req.body?.limit ?? req.query?.["limit"] ?? PAGE_SIZE);
  return res.status(200).json({
    ok: true,
    data: { ...extra, items, meta: { mode: "cursor", limit, nextCursor } },
  });
}

export function numberedResponse<T extends { data: unknown[]; meta: object }>(
  req: Request,
  res: Response,
  data: T,
) {
  if (!wantsPage(req, res)) return res.json({ ok: true, data });
  return res.json({
    ok: true,
    data: { items: data.data, meta: { ...data.meta, mode: "page" } },
  });
}
