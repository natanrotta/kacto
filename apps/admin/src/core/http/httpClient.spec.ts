import type { AxiosAdapter, InternalAxiosRequestConfig } from "axios";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AppError } from "@/core/errors/AppError";
import {
  httpClient,
  setAuthExpiredHandler,
  setSessionNonce,
} from "./httpClient";

const sent: InternalAxiosRequestConfig[] = [];

function respond(status: number, data: unknown): void {
  const adapter: AxiosAdapter = (config) => {
    sent.push(config);
    const response = { status, data, statusText: "", headers: {}, config };
    return status < 400
      ? Promise.resolve(response)
      : Promise.reject(
          Object.assign(new Error("failed"), {
            isAxiosError: true,
            config,
            response,
          }),
        );
  };
  httpClient.defaults.adapter = adapter;
}

describe("httpClient", () => {
  const expired = vi.fn();

  beforeEach(() => {
    sent.length = 0;
    expired.mockReset();
    setAuthExpiredHandler(expired);
    setSessionNonce(null);
    window.history.replaceState(null, "", "/leads");
  });
  afterEach(() => setAuthExpiredHandler(null));

  it("unwraps the envelope and sends the session nonce", async () => {
    respond(200, { ok: true, data: { id: "1" } });
    setSessionNonce("nonce-1");

    await expect(httpClient.get("/admin/auth/me")).resolves.toEqual({
      id: "1",
    });
    expect(sent[0]?.headers["X-CSRF-Token"]).toBe("nonce-1");
    expect(sent[0]?.withCredentials).toBe(true);
  });

  it("sends no nonce before a session exists", async () => {
    respond(200, { ok: true, data: null });

    await httpClient.post("/admin/auth/google", { credential: "c" });
    expect(sent[0]?.headers["X-CSRF-Token"]).toBeUndefined();
  });

  it("refuses an absolute URL, so the cookie never leaves the API", async () => {
    respond(200, {});

    await expect(
      httpClient.get("https://evil.example/x"),
    ).rejects.toMatchObject({
      code: "INVALID_URL",
    });
    await expect(httpClient.get("//evil.example/x")).rejects.toBeInstanceOf(
      AppError,
    );
    expect(sent).toHaveLength(0);
  });

  it.each([
    [401, "AUTH_TOKEN_INVALID"],
    [403, "AUTH_INSUFFICIENT_ROLE"],
    [403, "CSRF_TOKEN_INVALID"],
  ])("ends the session on %i %s", async (status, code) => {
    respond(status, { ok: false, error: { code, message: "no" } });
    setSessionNonce("nonce-1");

    await expect(
      httpClient.post("/admin/site-leads/search", {}),
    ).rejects.toMatchObject({
      code,
      statusCode: status,
    });
    expect(expired).toHaveBeenCalledTimes(1);

    // The nonce is gone: the next request carries none.
    respond(200, { ok: true, data: null });
    await httpClient.get("/admin/auth/me");
    expect(sent[sent.length - 1]?.headers["X-CSRF-Token"]).toBeUndefined();
  });

  it("keeps the session on any other refusal", async () => {
    respond(403, { ok: false, error: { code: "FORBIDDEN", message: "no" } });
    setSessionNonce("nonce-1");

    await expect(
      httpClient.post("/admin/site-leads/search", {}),
    ).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(expired).not.toHaveBeenCalled();
  });

  it("leaves the session probe and the sign-in screen alone", async () => {
    respond(401, { ok: false, error: { code: "AUTH_TOKEN_INVALID" } });
    setSessionNonce("nonce-1");

    await expect(httpClient.get("/admin/auth/me")).rejects.toBeInstanceOf(
      AppError,
    );
    window.history.replaceState(null, "", "/sign-in");
    await expect(
      httpClient.post("/admin/auth/pin/verify", {}),
    ).rejects.toBeInstanceOf(AppError);
    expect(expired).not.toHaveBeenCalled();
  });

  it("ignores a refusal that answers an older session", async () => {
    setSessionNonce("old");
    let fail: (() => void) | undefined;
    httpClient.defaults.adapter = (config) =>
      new Promise((_, reject) => {
        fail = () =>
          reject(
            Object.assign(new Error("failed"), {
              isAxiosError: true,
              config,
              response: { status: 401, data: {}, config },
            }),
          );
      });
    const pending = httpClient.post("/admin/site-leads/search", {});
    await vi.waitFor(() => expect(fail).toBeDefined());
    setSessionNonce("new");
    fail?.();

    await expect(pending).rejects.toBeInstanceOf(AppError);
    expect(expired).not.toHaveBeenCalled();
  });

  it("reports a request with no response as a network error", async () => {
    httpClient.defaults.adapter = () =>
      Promise.reject(Object.assign(new Error("down"), { isAxiosError: true }));

    await expect(httpClient.get("/admin/auth/me")).rejects.toMatchObject({
      code: "NETWORK_ERROR",
    });
  });
});
