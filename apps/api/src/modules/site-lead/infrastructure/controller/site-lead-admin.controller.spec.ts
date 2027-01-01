import type { Request, Response } from "express";
import { container } from "tsyringe";
import { SiteLeadAdminController } from "./site-lead-admin.controller";

describe("SiteLeadAdminController", () => {
  afterEach(() => vi.restoreAllMocks());

  it("answers a numbered page read as the signed-in support user", async () => {
    const meta = { page: 1, limit: 20, total: 1, totalPages: 1 };
    const data = [{ id: "l1", name: "Ana Gomes" }];
    const execute = vi.fn().mockResolvedValue({ data, meta });
    vi.spyOn(container, "resolve").mockReturnValue({ execute });
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    const body = { page: 1, limit: 20, search: "ana" };

    await new SiteLeadAdminController().search(
      { body, adminAuth: { userId: "admin-1" } } as unknown as Request,
      res as unknown as Response,
    );

    expect(execute).toHaveBeenCalledWith("admin-1", body);
    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json).toHaveBeenCalledWith({
      ok: true,
      data: { items: data, meta: { ...meta, mode: "page" } },
    });
  });
});
