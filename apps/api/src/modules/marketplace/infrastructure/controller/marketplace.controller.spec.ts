import { Request, Response } from "express";
import { ForbiddenError } from "@shared/error";
import { MarketplaceController } from "./marketplace.controller";

const mockExecute = vi.fn();

vi.mock("tsyringe", async (importOriginal) => ({
  ...((await importOriginal()) as object),
  container: { resolve: vi.fn(() => ({ execute: mockExecute })) },
}));

const active = { role: "USER", features: ["TAGS"] };

function mockReqRes(overrides: Partial<Request> = {}) {
  const req = {
    body: {},
    params: { key: "tags-origem" },
    auth: { userId: "u-1", accountId: "acc-1", active },
    ...overrides,
  } as unknown as Request;
  const json = vi.fn();
  const status = vi.fn().mockReturnValue({ json, send: vi.fn() });
  return { req, res: { status } as unknown as Response, status, json };
}

describe("MarketplaceController", () => {
  const controller = new MarketplaceController();
  beforeEach(() => vi.clearAllMocks());

  it("lists and reads with the seat of the session", async () => {
    mockExecute.mockResolvedValue({ models: [] });
    const { req, res, status, json } = mockReqRes();
    await controller.list(req, res);
    expect(mockExecute).toHaveBeenCalledWith("acc-1", active);
    await controller.get(req, res);
    expect(mockExecute).toHaveBeenLastCalledWith(
      "acc-1",
      active,
      "tags-origem",
      { includeInstallation: true },
    );
    expect(status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith({ ok: true, data: { models: [] } });
  });

  it("applies → 201, always for the account and the seat of the session", async () => {
    mockExecute.mockResolvedValue({ id: "ap-1" });
    const { req, res, status } = mockReqRes({
      body: { requestId: "r-1", accountId: "another", seat: { features: [] } },
    });
    await controller.apply(req, res);
    expect(mockExecute).toHaveBeenCalledWith({
      requestId: "r-1",
      key: "tags-origem",
      seat: active,
      accountId: "acc-1",
      userId: "u-1",
    });
    expect(status).toHaveBeenCalledWith(201);
  });

  it("uninstalls for the current account without accepting an account id from the caller", async () => {
    const { req, res, status } = mockReqRes({ body: { accountId: "other" } });
    await controller.uninstall(req, res);
    expect(mockExecute).toHaveBeenCalledWith("acc-1", active, "tags-origem");
    expect(status).toHaveBeenCalledWith(204);
  });

  it("refuses a session with no active seat", async () => {
    const { req, res } = mockReqRes({
      auth: { userId: "u-1", accountId: "acc-1" } as Request["auth"],
    });
    await expect(controller.list(req, res)).rejects.toBeInstanceOf(
      ForbiddenError,
    );
  });
});
