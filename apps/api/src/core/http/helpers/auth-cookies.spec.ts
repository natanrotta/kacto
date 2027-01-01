import { Response } from "express";

const { envMock } = vi.hoisted(() => ({
  envMock: {
    NODE_ENV: "development" as string,
    REFRESH_TOKEN_EXPIRES_IN: "30d" as string,
    COOKIE_DOMAIN: undefined as string | undefined,
  },
}));

vi.mock("../../config", () => ({
  env: envMock,
}));

vi.mock("@shared/util/parse-expires-in", () => ({
  parseExpiresIn: vi.fn(() => 2_592_000_000), // 30d in ms
}));

import {
  readAuthCookie,
  remembersSession,
  setAuthCookies,
  setAccessTokenCookie,
  clearAuthCookies,
  clearAccessTokenCookie,
  REFRESH_TOKEN_COOKIE,
  CSRF_TOKEN_COOKIE,
  ACCESS_TOKEN_COOKIE,
  SUPPORT_COOKIE,
  setSupportCookie,
  clearSupportCookie,
} from "./auth-cookies";

function mockRes() {
  const cookie = vi.fn();
  const clearCookie = vi.fn();
  return {
    cookie,
    clearCookie,
    res: { cookie, clearCookie } as unknown as Response,
  };
}

describe("auth-cookies helpers", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    envMock.NODE_ENV = "development";
    envMock.COOKIE_DOMAIN = undefined;
  });

  it("prefers the rotated credential and clears both cookie generations", () => {
    const { res, clearCookie } = mockRes();
    const cookies = { pingo_rt: "old", pingo_at: "token", pingo_csrf: "csrf" };
    expect(readAuthCookie({ cookies }, ACCESS_TOKEN_COOKIE)).toBe("token");
    expect(readAuthCookie({ cookies }, CSRF_TOKEN_COOKIE)).toBe("csrf");
    expect(readAuthCookie({ cookies }, REFRESH_TOKEN_COOKIE)).toBe("old");
    expect(
      readAuthCookie(
        { cookies: { ...cookies, kacto_rt: "new" } },
        REFRESH_TOKEN_COOKIE,
      ),
    ).toBe("new");
    clearAuthCookies(res);
    expect(clearCookie).toHaveBeenCalledWith("pingo_rt", { path: "/api/auth" });
    for (const key of ["pingo_at", "pingo_csrf"])
      expect(clearCookie).toHaveBeenCalledWith(key, { path: "/" });
  });

  it("keeps an unchecked login session-only through refresh", () => {
    const { cookie, res } = mockRes();
    setAuthCookies(res, "rt", "csrf", false);
    setAccessTokenCookie(res, "jwt", false);
    const cookies = Object.fromEntries(
      cookie.mock.calls.map(([key, value]) => [key, value]),
    );
    expect(cookies).toMatchObject({
      kacto_rt: "rt",
      kacto_at: "jwt",
      kacto_csrf: "csrf",
    });
    for (const [, , options] of cookie.mock.calls)
      expect(options).not.toHaveProperty("maxAge");
    expect(remembersSession({ cookies })).toBe(false);
    expect(remembersSession({ cookies: {} })).toBe(true);
  });

  describe("setAuthCookies", () => {
    it("should set both refresh and csrf cookies with lax sameSite in dev", () => {
      const { cookie, res } = mockRes();

      setAuthCookies(res, "rt-token", "csrf-token");

      expect(cookie).toHaveBeenCalledTimes(2);
      expect(cookie).toHaveBeenCalledWith(
        REFRESH_TOKEN_COOKIE,
        "rt-token",
        expect.objectContaining({
          httpOnly: true,
          secure: false,
          sameSite: "lax",
          path: "/api/auth",
          maxAge: 2_592_000_000,
        }),
      );
      expect(cookie).toHaveBeenCalledWith(
        CSRF_TOKEN_COOKIE,
        "csrf-token",
        expect.objectContaining({
          httpOnly: false,
          secure: false,
          sameSite: "lax",
          path: "/",
        }),
      );
    });

    it("should not include domain when COOKIE_DOMAIN is unset", () => {
      const { cookie, res } = mockRes();

      setAuthCookies(res, "rt", "csrf");

      const refreshOpts = cookie.mock.calls[0]![2] as Record<string, unknown>;
      expect(refreshOpts).not.toHaveProperty("domain");
    });

    it("should include domain when COOKIE_DOMAIN is set", () => {
      envMock.COOKIE_DOMAIN = ".example.com";
      const { cookie, res } = mockRes();

      setAuthCookies(res, "rt", "csrf");

      expect(cookie).toHaveBeenCalledWith(
        REFRESH_TOKEN_COOKIE,
        "rt",
        expect.objectContaining({ domain: ".example.com" }),
      );
      expect(cookie).toHaveBeenCalledWith(
        CSRF_TOKEN_COOKIE,
        "csrf",
        expect.objectContaining({ domain: ".example.com" }),
      );
    });
  });

  describe("setAccessTokenCookie", () => {
    it("sets kacto_at as an httpOnly, path-/ cookie (JS can't read it)", () => {
      const { cookie, res } = mockRes();

      setAccessTokenCookie(res, "jwt-access");

      expect(cookie).toHaveBeenCalledWith(
        ACCESS_TOKEN_COOKIE,
        "jwt-access",
        expect.objectContaining({
          httpOnly: true,
          secure: false,
          sameSite: "lax",
          path: "/",
          maxAge: 2_592_000_000,
        }),
      );
    });

    it("includes domain when COOKIE_DOMAIN is set", () => {
      envMock.COOKIE_DOMAIN = ".example.com";
      const { cookie, res } = mockRes();

      setAccessTokenCookie(res, "jwt");

      expect(cookie).toHaveBeenCalledWith(
        ACCESS_TOKEN_COOKIE,
        "jwt",
        expect.objectContaining({ domain: ".example.com" }),
      );
    });
  });

  describe("clearAuthCookies", () => {
    it("should clear refresh, csrf AND access cookies with matching paths", () => {
      const { clearCookie, res } = mockRes();

      clearAuthCookies(res);

      expect(clearCookie).toHaveBeenCalledWith(REFRESH_TOKEN_COOKIE, {
        path: "/api/auth",
      });
      expect(clearCookie).toHaveBeenCalledWith(CSRF_TOKEN_COOKIE, {
        path: "/",
      });
      expect(clearCookie).toHaveBeenCalledWith(ACCESS_TOKEN_COOKIE, {
        path: "/",
      });
    });

    it("includes the domain in clearCookie when COOKIE_DOMAIN is set (else the browser keeps the cookie)", () => {
      envMock.COOKIE_DOMAIN = ".example.com";
      const { clearCookie, res } = mockRes();

      clearAuthCookies(res);

      expect(clearCookie).toHaveBeenCalledWith(ACCESS_TOKEN_COOKIE, {
        path: "/",
        domain: ".example.com",
      });
    });
  });

  describe("clearAccessTokenCookie", () => {
    it("clears the access + csrf cookies but NOT the refresh cookie", () => {
      const { clearCookie, res } = mockRes();

      clearAccessTokenCookie(res);

      expect(clearCookie).toHaveBeenCalledWith(ACCESS_TOKEN_COOKIE, {
        path: "/",
      });
      expect(clearCookie).toHaveBeenCalledWith(CSRF_TOKEN_COOKIE, {
        path: "/",
      });
      expect(clearCookie).not.toHaveBeenCalledWith(
        REFRESH_TOKEN_COOKIE,
        expect.anything(),
      );
    });
  });

  describe("support cookie (admin panel)", () => {
    it("is HttpOnly, Strict, scoped to /api/admin and host-only", () => {
      envMock.COOKIE_DOMAIN = ".example.com";
      const { res, cookie, clearCookie } = mockRes();
      const expires = new Date("2030-01-01T00:00:00Z");

      setSupportCookie(res, "support-jwt", expires);
      clearSupportCookie(res);

      const options = {
        httpOnly: true,
        secure: false,
        sameSite: "strict",
        path: "/api/admin",
      };
      expect(SUPPORT_COOKIE).toBe("kacto_support");
      expect(cookie).toHaveBeenCalledWith(SUPPORT_COOKIE, "support-jwt", {
        ...options,
        expires,
      });
      // Never the shared domain: a sibling subdomain must not receive it.
      expect(cookie.mock.calls[0]![2]).not.toHaveProperty("domain");
      expect(clearCookie).toHaveBeenCalledWith(SUPPORT_COOKIE, options);
      envMock.COOKIE_DOMAIN = undefined;
    });
  });
});
