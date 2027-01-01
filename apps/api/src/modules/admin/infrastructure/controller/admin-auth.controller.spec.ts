import type { Request, Response } from "express";
import { container } from "tsyringe";
import { SUPPORT_COOKIE } from "@core/http/helpers/auth-cookies";
import { AdminAuthController } from "./admin-auth.controller";

const user = {
  id: "u1",
  name: "Ana",
  email: "ana@kacto.digital",
  isSupport: true,
};
const expiresAt = "2030-01-01T00:00:00.000Z";

function mockRes(locals = {}) {
  const res = {
    locals,
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
    cookie: vi.fn(),
    clearCookie: vi.fn(),
  };
  return res as typeof res & Response;
}
const resolves = (value: unknown) =>
  vi
    .spyOn(container, "resolve")
    .mockReturnValue({ execute: vi.fn().mockResolvedValue(value) });

describe("AdminAuthController", () => {
  const sut = new AdminAuthController();
  afterEach(() => vi.restoreAllMocks());

  it("answers the Google step and a resend with the challenge", async () => {
    const challenge = { challengeId: "c1", maskedEmail: "a***@kacto.digital" };
    for (const step of [sut.googleSignIn, sut.resendPin]) {
      resolves(challenge);
      const res = mockRes();
      await step.call(sut, { body: {} } as Request, res);
      expect(res.json).toHaveBeenCalledWith({ ok: true, data: challenge });
      expect(res.cookie).not.toHaveBeenCalled();
    }
  });

  it("puts the session token in the HttpOnly cookie and never in the body", async () => {
    resolves({ token: "support-jwt", csrfToken: "nonce", expiresAt, user });
    const res = mockRes();

    await sut.verifyPin({ body: {} } as Request, res);

    expect(res.cookie).toHaveBeenCalledWith(SUPPORT_COOKIE, "support-jwt", {
      httpOnly: true,
      secure: false,
      sameSite: "strict",
      path: "/api/admin",
      expires: new Date(expiresAt),
    });
    expect(res.json).toHaveBeenCalledWith({
      ok: true,
      data: { csrfToken: "nonce", expiresAt, user },
    });
    expect(JSON.stringify(res.json.mock.calls)).not.toContain("support-jwt");
  });

  it("gives the page its nonce back on a reload", async () => {
    const execute = vi.fn().mockResolvedValue(user);
    vi.spyOn(container, "resolve").mockReturnValue({ execute });
    const res = mockRes({ supportSession: { csrfToken: "nonce", expiresAt } });

    await sut.me({ adminAuth: { userId: "u1" } } as unknown as Request, res);

    expect(execute).toHaveBeenCalledWith("u1");
    expect(res.json).toHaveBeenCalledWith({
      ok: true,
      data: { user, csrfToken: "nonce", expiresAt },
    });
  });

  it("clears the cookie with the scope it was set with", async () => {
    const res = mockRes();
    await sut.signOut({} as Request, res);
    expect(res.clearCookie).toHaveBeenCalledWith(SUPPORT_COOKIE, {
      httpOnly: true,
      secure: false,
      sameSite: "strict",
      path: "/api/admin",
    });
    expect(res.json).toHaveBeenCalledWith({ ok: true, data: null });
  });
});
