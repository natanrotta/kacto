import axios, { AxiosError, AxiosHeaders } from "axios";
import { it, expect, vi, afterEach } from "vitest";
import { STORAGE_KEYS } from "@/shared/constants/storageKeys";
import { stripQueryString } from "@/shared/lib/error-reporter";
import { httpClient, setRequestAccount } from "./httpClient";
import { retrySeconds } from "./apiUrl";

const adapter = httpClient.defaults.adapter;
afterEach(() => {
  httpClient.defaults.adapter = adapter;
  setRequestAccount();
  sessionStorage.removeItem(STORAGE_KEYS.emailVerifyToken);
  vi.restoreAllMocks();
});

it("discards a late success across A → B → A", async () => {
  setRequestAccount("a");
  let start!: () => void, finish!: () => void;
  const started = new Promise<void>((resolve) => {
    start = resolve;
  });
  const gate = new Promise<void>((resolve) => {
    finish = resolve;
  });
  httpClient.defaults.adapter = async (config) => {
    start();
    await gate;
    return {
      config,
      data: "old",
      status: 200,
      statusText: "OK",
      headers: new AxiosHeaders(),
    };
  };
  const read = httpClient.get("/contacts/c1").catch((e) => e);
  await started;
  setRequestAccount("b");
  setRequestAccount("a");
  finish();
  expect(axios.isCancel(await read)).toBe(true);
});

it("sends an email credential only to the two verification operations", async () => {
  sessionStorage.setItem(STORAGE_KEYS.emailVerifyToken, "scoped");
  const sent: unknown[] = [];
  httpClient.defaults.adapter = async (config) => {
    sent.push(config.headers.Authorization);
    return {
      config,
      data: {},
      status: 200,
      statusText: "OK",
      headers: new AxiosHeaders(),
    };
  };
  for (const path of [
    "/auth/email-verification/send",
    "/auth/email-verification/verify",
    "/contacts/list",
    "/contacts?search=/auth/email-verification/send",
  ])
    await httpClient.post(path);
  expect(sent).toEqual([
    "Bearer scoped",
    "Bearer scoped",
    undefined,
    undefined,
  ]);
  for (const path of ["https://example.org/path", "//example.org/path"])
    await expect(httpClient.get(path)).rejects.toMatchObject({
      code: "ERR_CANCELED",
    });
  expect(sent).toHaveLength(4);
});

it.each([401, 403, 404, 422, 429])(
  "keeps a domain failure typed without replay (%i)",
  async (status) => {
    const send = vi.fn();
    const refresh = vi.spyOn(axios, "post");
    httpClient.defaults.adapter = async (config) => {
      send();
      throw new AxiosError("domain", "ERR_BAD_REQUEST", config, undefined, {
        config,
        status,
        statusText: "",
        headers: { "retry-after": "17" },
        data: { error: { code: "INVALID_CREDENTIALS", message: "invalid" } },
      });
    };
    await expect(httpClient.post("/contacts", {})).rejects.toMatchObject({
      statusCode: status,
      ...(status === 429 ? { details: { retryAfter: 17 } } : {}),
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(refresh).not.toHaveBeenCalled();
  },
);
it("understands Retry-After dates and removes sensitive fragments from relative URLs", () => {
  const now = Date.UTC(2026, 0, 1);
  expect(retrySeconds(new Date(now + 23000).toUTCString(), now)).toBe(23);
  expect(retrySeconds("invalid")).toBeUndefined();
  expect(stripQueryString("/#invite=opaque")).toBe("/");
  expect(
    stripQueryString("https://example.org/reset-password?token=opaque"),
  ).toBe("https://example.org/reset-password");
});
