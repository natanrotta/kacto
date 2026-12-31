import type { Request, Response } from "express";
import { QuickTextController } from "./quick-text.controller";

const texts = { list: vi.fn(), save: vi.fn(), remove: vi.fn() };
vi.mock("tsyringe", async (original) => ({
  ...(await original<typeof import("tsyringe")>()),
  container: { resolve: () => texts },
}));

const controller = new QuickTextController();
const request = (body: unknown, id?: string) =>
  ({
    auth: { accountId: "account" },
    params: { id },
    body,
  }) as unknown as Request;
const response = () =>
  ({
    status: vi.fn().mockReturnThis(),
    json: vi.fn(),
    send: vi.fn(),
  }) as unknown as Response;

describe("QuickTextController", () => {
  it("lists only the authenticated account with the requested filter", async () => {
    const page = { items: [], meta: { nextCursor: null } };
    texts.list.mockResolvedValue(page);
    const res = response();
    await controller.list(request({ search: "oi" }), res);
    expect(texts.list).toHaveBeenCalledWith("account", { search: "oi" });
    expect(res.json).toHaveBeenCalledWith({ ok: true, data: page });
  });

  it.each([
    [undefined, 201],
    ["one", 200],
  ] as const)("saves %s with status %s", async (id, status) => {
    const body = { title: "Olá", shortcut: "oi", body: "Olá!" };
    const res = response();
    const data = { ...body, id: "one" };
    texts.save.mockResolvedValue(data);
    await controller.save(request(body, id), res);
    expect(texts.save).toHaveBeenCalledWith("account", body, id);
    expect(res.status).toHaveBeenCalledWith(status);
    expect(res.json).toHaveBeenCalledWith({ ok: true, data });
  });

  it("deletes by account and path id", async () => {
    const res = response();
    await controller.remove(request({}, "one"), res);
    expect(texts.remove).toHaveBeenCalledWith("account", "one");
    expect(res.status).toHaveBeenCalledWith(204);
    expect(res.send).toHaveBeenCalledWith();
  });
});
