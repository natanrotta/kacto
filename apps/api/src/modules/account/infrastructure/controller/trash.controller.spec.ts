import type { Request, Response } from "express";
import { TrashController } from "./trash.controller";
const operations = vi.hoisted(() => ({
  list: vi.fn(),
  preview: vi.fn(),
  restore: vi.fn(),
}));
vi.mock("tsyringe", async (original) => ({
  ...(await original<typeof import("tsyringe")>()),
  container: { resolve: () => operations },
}));
function setup() {
  const auth = { accountId: "account-1", userId: "user-1" };
  const req = {
    auth,
    body: {
      accountId: "other",
      userId: "other",
      zone: "UTC",
      entity: "contact",
    },
  } as unknown as Request;
  const json = vi.fn(),
    send = vi.fn(),
    status = vi.fn().mockReturnValue({ send });
  const res = { json, send, status } as unknown as Response;
  return { sut: new TrashController(), req, res, auth, json, send, status };
}
describe("TrashController", () => {
  beforeEach(() => vi.clearAllMocks());
  it.each(["list", "preview"] as const)(
    "returns the authorized %s only",
    async (operation) => {
      const { sut, req, res, auth, json } = setup();
      const data = { items: [] };
      operations[operation].mockResolvedValue(data);
      await sut[operation](req, res);
      expect(operations[operation]).toHaveBeenCalledWith(auth, req.body);
      expect(json).toHaveBeenCalledWith({ ok: true, data });
    },
  );
  it("only acknowledges a completed restore", async () => {
    const { sut, req, res, auth, status, send } = setup();
    operations.restore.mockRejectedValueOnce(new Error("stale"));
    await expect(sut.restore(req, res)).rejects.toThrow("stale");
    expect(send).not.toHaveBeenCalled();
    await sut.restore(req, res);
    expect(operations.restore).toHaveBeenCalledWith(auth, req.body);
    expect(status).toHaveBeenCalledWith(204);
    expect(send).toHaveBeenCalledOnce();
  });
});
