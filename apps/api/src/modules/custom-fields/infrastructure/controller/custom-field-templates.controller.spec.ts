import { PAGE_MEDIA_TYPE } from "@kacto/shared-types";
import type { Request, Response } from "express";
import { CustomFieldTemplatesController } from "./custom-field-templates.controller";

const mockExecute = vi.fn();

vi.mock("tsyringe", async (importOriginal) => ({
  ...((await importOriginal()) as object),
  container: { resolve: vi.fn(() => ({ execute: mockExecute })) },
}));

describe("CustomFieldTemplatesController", () => {
  const controller = new CustomFieldTemplatesController();
  const json = vi.fn();
  const send = vi.fn();
  const status = vi.fn().mockReturnValue({ json, send });
  const res = { status } as unknown as Response;
  // The account always comes from the session, never from the body.
  const req = {
    params: { id: "t1" },
    body: { name: "Dados", accountId: "x", id: "x" },
    auth: {
      active: { features: ["CONTACTS"] },
      accountId: "acc-1",
      userId: "u1",
    },
  } as unknown as Request;

  beforeEach(() => {
    vi.clearAllMocks();
    status.mockReturnValue({ json, send });
    mockExecute.mockResolvedValue({ id: "t1" });
  });

  it.each([true, false])(
    "lists with the negotiated response (page = %s)",
    async (current) => {
      const page = {
        items: [{ id: "a" }],
        meta: { mode: "cursor", limit: 20, nextCursor: null },
      };
      mockExecute.mockResolvedValueOnce(page);
      await controller.list(
        {
          ...req,
          headers: current ? { accept: PAGE_MEDIA_TYPE } : {},
          query: { state: "archived", fieldType: "DATE" },
        } as unknown as Request,
        { status, type: vi.fn(), vary: vi.fn() } as unknown as Response,
      );
      expect(mockExecute).toHaveBeenCalledWith(
        "acc-1",
        expect.objectContaining({ state: "archived", fieldType: "DATE" }),
      );
      expect(status).toHaveBeenCalledWith(200);
      expect(json).toHaveBeenCalledWith({
        ok: true,
        data: current ? page : page.items,
      });
    },
  );

  it.each([
    ["get", 200, ["acc-1", "t1", ["CONTACTS"]]],
    [
      "create",
      201,
      [{ name: "Dados", features: ["CONTACTS"], accountId: "acc-1", id: "x" }],
    ],
    [
      "update",
      200,
      [
        {
          userId: "u1",
          name: "Dados",
          features: ["CONTACTS"],
          accountId: "acc-1",
          id: "t1",
        },
      ],
    ],
    ["apply", 202, ["acc-1", "t1", "u1", ["CONTACTS"]]],
    ["archive", 200, ["acc-1", "t1", true, ["CONTACTS"]]],
    ["unarchive", 200, ["acc-1", "t1", false, ["CONTACTS"]]],
  ] as const)("%s → %i", async (method, code, args) => {
    await controller[method](req, res);
    expect(mockExecute).toHaveBeenCalledWith(...args);
    expect(status).toHaveBeenCalledWith(code);
    expect(json).toHaveBeenCalledWith({ ok: true, data: { id: "t1" } });
  });

  it("delete → 204", async () => {
    await controller.delete(req, res);
    expect(mockExecute).toHaveBeenCalledWith("acc-1", "t1", ["CONTACTS"]);
    expect(status).toHaveBeenCalledWith(204);
    expect(send).toHaveBeenCalled();
  });
});
