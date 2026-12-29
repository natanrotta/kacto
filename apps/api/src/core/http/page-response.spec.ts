import { validatePageRequest } from "./middlewares/validate-request.middleware";
import {
  LegacyPickerPageSchema,
  PickerPageQuerySchema,
  UuidParamSchema,
} from "@shared/dto/common.dto";
import { ValidationError } from "@shared/error";
import type { Request, Response } from "express";
import { PAGE_MEDIA_TYPE } from "@kacto/shared-types";
import { cursorResponse, numberedResponse } from "./page-response";
function setup(accept: string) {
  const req = {
    headers: { accept },
    query: { limit: 20 },
  } as unknown as Request;
  const json = vi.fn();
  const res = {
    status: vi.fn().mockReturnThis(),
    type: vi.fn(),
    json,
  } as unknown as Response;
  return { req, res, json };
}
it("keeps a legacy payload without the dashboard media type", () => {
  const { req, res, json } = setup("application/json");
  const data = { tags: ["one"], nextCursor: null };
  cursorResponse(req, res, data, "tags");
  expect(json).toHaveBeenCalledWith({ ok: true, data });
});
it.each([PAGE_MEDIA_TYPE, "application/vnd.pingo.page+json"])(
  "keeps the watermark and the negotiated type for %s",
  (accept) => {
    const { req, res, json } = setup(accept);
    cursorResponse(
      req,
      res,
      { chats: ["one"], serverTime: "now", nextCursor: "a" },
      "chats",
    );
    expect(res.type).toHaveBeenCalledWith(accept);
    expect(json).toHaveBeenCalledWith({
      ok: true,
      data: {
        items: ["one"],
        serverTime: "now",
        meta: { mode: "cursor", limit: 20, nextCursor: "a" },
      },
    });
  },
);
it("uses the same items envelope with page counts", () => {
  const { req, res, json } = setup(PAGE_MEDIA_TYPE);
  const meta = { limit: 20, page: 1, total: 0, totalPages: 0 };
  numberedResponse(req, res, { data: [], meta });
  expect(json).toHaveBeenCalledWith({
    ok: true,
    data: { items: [], meta: { ...meta, mode: "page" } },
  });
});

describe("negotiated validation", () => {
  const validate = validatePageRequest(
    { query: PickerPageQuerySchema, params: UuidParamSchema },
    { query: LegacyPickerPageSchema },
  );
  it.each([
    [PAGE_MEDIA_TYPE, 20, true],
    [PAGE_MEDIA_TYPE, 21, false],
    ["application/json", 100, true],
    ["application/json", 101, false],
  ] as const)("validates %s with limit %d", (accept, limit, valid) => {
    const { req, res } = setup(accept);
    req.params = { id: "ff07ad87-584b-46e4-9da2-7056050062c1" };
    req.query = { limit: String(limit) };
    const next = vi.fn();
    validate(req, res, next);
    if (valid) expect(next).toHaveBeenCalledWith();
    else expect(next).toHaveBeenCalledWith(expect.any(ValidationError));
    req.params = { id: "broken" };
    next.mockClear();
    validate(req, res, next);
    expect(next).toHaveBeenCalledWith(expect.any(ValidationError));
  });
});
