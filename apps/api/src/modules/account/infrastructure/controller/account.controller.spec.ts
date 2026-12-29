import { Request, Response } from "express";
import { AccountController } from "./account.controller";

const mockExecute = vi.fn();

vi.mock("tsyringe", async (importOriginal) => ({
  ...((await importOriginal()) as object),
  container: { resolve: vi.fn(() => ({ execute: mockExecute })) },
}));

function mockReqRes(overrides: Partial<Request> = {}) {
  const req = {
    body: {},
    params: { id: "d1" },
    auth: { userId: "u-1", accountId: "acc-1", language: "pt-BR" },
    ...overrides,
  } as unknown as Request;
  const json = vi.fn();
  const send = vi.fn();
  const status = vi.fn().mockReturnValue({ json, send });
  const res = { status, json, send } as unknown as Response;
  return { req, res, status, json, send };
}

describe("AccountController", () => {
  const controller = new AccountController();

  beforeEach(() => vi.clearAllMocks());

  it("reads Home with the account and features of the session only", async () => {
    const { req, res, json } = mockReqRes({
      query: {
        accountId: "another",
        features: "PIPELINE",
        minDays: "7",
        timeZone: "America/Sao_Paulo",
      },
    });
    req.auth.active = {
      id: "acc-1",
      name: "Demo",
      role: "USER",
      owner: false,
      features: ["INBOX"],
    };
    const data = { days: [], messages: [] };
    mockExecute.mockResolvedValue(data);
    await controller.getHome(req, res);
    expect(mockExecute).toHaveBeenCalledWith(
      "acc-1",
      ["INBOX"],
      "America/Sao_Paulo",
      { minDays: "7" },
    );
    expect(json).toHaveBeenCalledWith({ ok: true, data });
  });

  it("reads and writes branding in the authenticated account", async () => {
    const body = { theme: "forest", logo: null, displayName: "Acme" };
    mockExecute.mockResolvedValue(body);
    const { req, res, json } = mockReqRes({ body });
    await controller.getBranding(req, res);
    expect(mockExecute).toHaveBeenCalledWith("acc-1");
    await controller.saveBranding(req, res);
    expect(mockExecute).toHaveBeenCalledWith("acc-1", body);
    expect(json).toHaveBeenCalledWith({ ok: true, data: body });
  });

  it("listApiTokens → 200", async () => {
    mockExecute.mockResolvedValue({ items: [], meta: { nextCursor: null } });
    const { req, res, json } = mockReqRes();
    await controller.listApiTokens(req, res);
    expect(mockExecute).toHaveBeenCalledWith("acc-1", {});
    expect(json).toHaveBeenCalledWith({ ok: true, data: [] });
  });

  it("createApiToken → 201, always for the session's account", async () => {
    mockExecute.mockResolvedValue({ token: "pgo_x" });
    const { req, res, status } = mockReqRes({
      body: { name: "t", accountId: "someone-else", userId: "x" },
    });
    await controller.createApiToken(req, res);
    expect(mockExecute).toHaveBeenCalledWith({
      name: "t",
      accountId: "acc-1",
      userId: "u-1",
    });
    expect(status).toHaveBeenCalledWith(201);
  });

  it("revokeApiToken → 204", async () => {
    mockExecute.mockResolvedValue(undefined);
    const { req, res, status } = mockReqRes({ params: { id: "t1" } });
    await controller.revokeApiToken(req, res);
    expect(mockExecute).toHaveBeenCalledWith({
      accountId: "acc-1",
      userId: "u-1",
      tokenId: "t1",
    });
    expect(status).toHaveBeenCalledWith(204);
  });
});
