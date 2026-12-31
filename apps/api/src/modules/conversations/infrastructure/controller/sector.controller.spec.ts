import type { Request, Response } from "express";
import { SectorController } from "./sector.controller";

const sectors = {
  assign: vi.fn(),
  list: vi.fn(),
  save: vi.fn(),
  remove: vi.fn(),
};
vi.mock("tsyringe", async (original) => ({
  ...(await original<typeof import("tsyringe")>()),
  container: { resolve: () => sectors },
}));

const controller = new SectorController();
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

describe("SectorController", () => {
  it("lists only the authenticated account with the requested filter", async () => {
    const page = { items: [], meta: { nextCursor: null } };
    sectors.list.mockResolvedValue(page);
    const res = response();
    await controller.list(request({ search: "oi" }), res);
    expect(sectors.list).toHaveBeenCalledWith(
      "account",
      { search: "oi" },
      false,
    );
    expect(res.json).toHaveBeenCalledWith({ ok: true, data: page });
  });

  it.each([
    [undefined, 201],
    ["one", 200],
  ] as const)("saves %s with status %s", async (id, status) => {
    const body = {
      name: "Sales",
      emoji: "👩🏽‍💻",
      color: "blue",
      membershipIds: [],
    };
    const res = response();
    const data = { id: "one" };
    sectors.save.mockResolvedValue(data.id);
    await controller.save(request(body, id), res);
    expect(sectors.save).toHaveBeenCalledWith("account", body, id);
    expect(res.status).toHaveBeenCalledWith(status);
    expect(res.json).toHaveBeenCalledWith({ ok: true, data });
  });

  it("clears only the given chat in the authenticated account", async () => {
    const res = response();
    await controller.assign(request({ sectorId: null }, "chat"), res);
    expect(sectors.assign).toHaveBeenCalledWith("account", "chat", null);
    expect(res.status).toHaveBeenCalledWith(204);
  });
  it("deletes by account and path id", async () => {
    const res = response();
    await controller.remove(request({}, "one"), res);
    expect(sectors.remove).toHaveBeenCalledWith("account", "one");
    expect(res.status).toHaveBeenCalledWith(204);
    expect(res.send).toHaveBeenCalledWith();
  });
});
