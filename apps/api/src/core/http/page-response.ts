import type { Request, Response } from "express";
import { PAGE_MEDIA_TYPE, PAGE_SIZE } from "@kacto/shared-types";

/** Keep the response shape and content type negotiated by existing clients. */
export function acceptsPage(req: Request) {
  const accept = req.headers?.accept;
  return (
    accept === PAGE_MEDIA_TYPE || accept === "application/vnd.pingo.page+json"
  );
}

export function legacyPosition(req: Request) {
  return !acceptsPage(req) && (req.body?.cursor || req.query?.["cursor"])
    ? { allowLegacyCursor: true }
    : {};
}
export function wantsPage(req: Request, res: Response) {
  res.vary?.("Accept");
  if (!acceptsPage(req)) return false;
  res.type(req.headers.accept!);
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
