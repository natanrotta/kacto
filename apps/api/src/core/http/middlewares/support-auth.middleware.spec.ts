import type { Request, Response } from "express";
import { ErrorCodes } from "@shared/error/error-codes";
import { supportIdentity } from "@shared/util/support-identity";
import { SUPPORT_COOKIE } from "../helpers/auth-cookies";
import { supportAuthMiddleware } from "./support-auth.middleware";

const jwt = { verify: vi.fn() };
const users = { findById: vi.fn() };

vi.mock("tsyringe", () => ({
  container: {
    resolve: vi.fn((token: string) =>
      token === "JwtProvider" ? jwt : token === "UserRepository" ? users : {},
    ),
  },
}));
vi.mock("./support-rate-limit.middleware", () => ({
  supportRateLimit: vi.fn(),
}));

const exp = 2_000_000_000;
const payload = {
  userId: "u1",
  tokenVersion: 3,
  sessionId: "nonce",
  scope: "support:pin",
  supportIdentity: supportIdentity("google-1"),
  exp,
};
const support = {
  id: "u1",
  deletedAt: null,
  tokenVersion: 3,
  isSupport: true,
  isActive: true,
  googleId: "google-1",
  language: "pt-BR",
};

function call(
  options: {
    method?: string;
    cookie?: string | null;
    headers?: Record<string, string>;
  } = {},
) {
  const req = {
    method: options.method ?? "GET",
    cookies:
      options.cookie === null
        ? {}
        : { [SUPPORT_COOKIE]: options.cookie ?? "session-jwt" },
    headers: options.headers ?? {},
  } as unknown as Request;
  const res = { locals: {} } as unknown as Response;
  const next = vi.fn();
  const limit = vi.fn((_req, _res, done) => done());
  return { req, res, next, limit, run: supportAuthMiddleware(limit) };
}

describe("supportAuthMiddleware", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    jwt.verify.mockReturnValue(payload);
    users.findById.mockResolvedValue(support);
  });

  it("lets an active support user read, then applies the per-user limit", async () => {
    const { req, res, next, limit, run } = call();
    await run(req, res, next);
    expect(jwt.verify).toHaveBeenCalledWith("session-jwt");
    expect(req.adminAuth).toEqual({ userId: "u1", language: "pt-BR" });
    expect(res.locals["supportSession"]).toEqual({
      csrfToken: "nonce",
      expiresAt: new Date(exp * 1000).toISOString(),
    });
    expect(limit).toHaveBeenCalledOnce();
    expect(next).toHaveBeenCalledWith();
  });

  it("reads the session from its cookie only, never from a Bearer header", async () => {
    const { req, res, next, limit, run } = call({
      cookie: null,
      headers: { authorization: "Bearer session-jwt" },
    });
    await run(req, res, next);
    expect(next.mock.calls[0]![0]).toMatchObject({
      statusCode: 401,
      code: ErrorCodes.AUTH_NO_TOKEN,
    });
    expect(jwt.verify).not.toHaveBeenCalled();
    expect(limit).not.toHaveBeenCalled();
  });

  it.each([
    ["a dashboard session", { ...payload, scope: undefined }],
    ["another scope", { ...payload, scope: "email:verify" }],
    ["a token without the nonce", { ...payload, sessionId: undefined }],
  ])("refuses %s", async (_name, token) => {
    jwt.verify.mockReturnValue(token);
    const { req, res, next, run } = call();
    await run(req, res, next);
    expect(next.mock.calls[0]![0]).toMatchObject({
      statusCode: 401,
      code: ErrorCodes.AUTH_TOKEN_INVALID,
    });
    expect(users.findById).not.toHaveBeenCalled();
  });

  it.each([
    ["a removed user", null, 401, ErrorCodes.AUTH_TOKEN_INVALID],
    [
      "a bumped token version",
      { ...support, tokenVersion: 4 },
      401,
      ErrorCodes.AUTH_TOKEN_REVOKED,
    ],
    [
      "a user who lost the role",
      { ...support, isSupport: false },
      403,
      ErrorCodes.AUTH_INSUFFICIENT_ROLE,
    ],
    [
      "an inactive user",
      { ...support, isActive: false },
      401,
      ErrorCodes.AUTH_TOKEN_REVOKED,
    ],
    [
      "an unlinked Google account",
      { ...support, googleId: null },
      401,
      ErrorCodes.AUTH_TOKEN_REVOKED,
    ],
    [
      "another Google account",
      { ...support, googleId: "google-2" },
      401,
      ErrorCodes.AUTH_TOKEN_REVOKED,
    ],
  ])("ends the session of %s", async (_name, user, statusCode, code) => {
    users.findById.mockResolvedValue(user);
    const { req, res, next, limit, run } = call();
    await run(req, res, next);
    expect(next.mock.calls[0]![0]).toMatchObject({ statusCode, code });
    expect(req.adminAuth).toBeUndefined();
    expect(limit).not.toHaveBeenCalled();
  });

  it("requires the session nonce on a write", async () => {
    const refused: Record<string, string>[] = [{}, { "x-csrf-token": "other" }];
    for (const headers of refused) {
      const { req, res, next, limit, run } = call({ method: "POST", headers });
      await run(req, res, next);
      expect(next.mock.calls[0]![0]).toMatchObject({
        statusCode: 403,
        code: ErrorCodes.CSRF_TOKEN_INVALID,
      });
      expect(limit).not.toHaveBeenCalled();
    }
    const { req, res, next, run } = call({
      method: "POST",
      headers: { "x-csrf-token": "nonce" },
    });
    await run(req, res, next);
    expect(next).toHaveBeenCalledWith();
  });

  it("refuses a read that carries the nonce of another session", async () => {
    const { req, res, next, run } = call({
      headers: { "x-csrf-token": "stale" },
    });
    await run(req, res, next);
    expect(next.mock.calls[0]![0]).toMatchObject({
      code: ErrorCodes.CSRF_TOKEN_INVALID,
    });
  });

  it("passes on what the rate limit answers", async () => {
    const { req, res, next, run } = call();
    const failure = new Error("counter offline");
    await supportAuthMiddleware(() => Promise.reject(failure))(req, res, next);
    expect(next).toHaveBeenCalledWith(failure);
    void run;
  });
});
