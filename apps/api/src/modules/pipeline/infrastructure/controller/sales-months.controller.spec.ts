import type { Request, Response } from "express";
import { SalesMonthsController } from "./sales-months.controller";
const operations = vi.hoisted(() => ({
  read: vi.fn(),
  configure: vi.fn(),
  adjust: vi.fn(),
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
  return {
    sut: new SalesMonthsController(),
    req,
    res,
    auth,
    json,
    send,
    status,
  };
}
describe("SalesMonthsController", () => {
  it("schedules only for the authenticated administrator", async () => {
    const { sut, req, res, auth } = setup();
    req.body.effectiveMonth = "2028-03";
    await sut.configure(req, res);
    expect(operations.configure).toHaveBeenCalledWith(auth.accountId, "UTC", {
      actor: auth.userId,
      effectiveMonth: "2028-03",
    });
  });
  beforeEach(() => vi.clearAllMocks());
  it.each(["read", "configure", "adjust"] as const)(
    "uses the session identity for %s",
    async (operation) => {
      const { sut, req, res, auth, json } = setup();
      const data = { months: [] };
      operations[operation].mockResolvedValue(data);
      await sut[operation](req, res);
      const fields =
        operation === "adjust"
          ? [auth.userId, req.body]
          : operation === "configure"
            ? ["UTC"]
            : [];
      expect(operations[operation]).toHaveBeenCalledWith(
        auth.accountId,
        ...fields,
      );
      expect(json).toHaveBeenCalledWith({ ok: true, data });
    },
  );
  it("does not expose a report on denied adjustment", async () => {
    const { sut, req, res, json } = setup();
    operations.adjust.mockRejectedValueOnce(new Error("denied"));
    await expect(sut.adjust(req, res)).rejects.toThrow("denied");
    expect(json).not.toHaveBeenCalled();
  });
});
