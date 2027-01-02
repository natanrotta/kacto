import { afterEach, expect, it, vi } from "vitest";
import { stripBreadcrumbUrls } from "./error-reporter";

const { start, notify, performanceStart } = vi.hoisted(() => ({
  start: vi.fn(),
  notify: vi.fn(),
  performanceStart: vi.fn(),
}));
vi.mock("@bugsnag/js", () => ({ default: { start, notify } }));
vi.mock("@bugsnag/browser-performance", () => ({
  default: { start: performanceStart },
  DefaultRoutingProvider: class {
    constructor(public resolveRoute: (url: URL) => string) {}
  },
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetAllMocks();
});

const route = () => "/devices/:id";
async function load(mode = "production", key = "test-key") {
  vi.resetModules();
  vi.stubEnv("MODE", mode);
  vi.stubEnv("VITE_BUGSNAG_API_KEY", key);
  vi.stubEnv("VITE_API_URL", "/api");
  return import("./error-reporter");
}

it("never sends tests or starts with a missing key", async () => {
  (await load("test")).initErrorReporter(route);
  (await load("production", "")).initErrorReporter(route);
  expect(start).not.toHaveBeenCalled();
  expect(performanceStart).not.toHaveBeenCalled();
});

it("keeps error reporting active when performance fails and marks React crashes unhandled", async () => {
  const reporter = await load("development");
  performanceStart.mockImplementationOnce(() => {
    throw new Error("unavailable");
  });
  reporter.initErrorReporter(route);
  reporter.initErrorReporter(route);
  expect(start).toHaveBeenCalledTimes(1);
  expect(performanceStart).toHaveBeenCalledTimes(1);
  for (const call of [start, performanceStart]) {
    expect(call.mock.calls[0]![0]).toMatchObject({
      apiKey: "test-key",
      releaseStage: "development",
      appVersion: "test",
    });
  }
  reporter.reportRenderError(
    new Error("boom"),
    "    at Inbox (https://example.org/?token=private)",
  );
  const event = { severity: "warning", unhandled: false, addMetadata: vi.fn() };
  notify.mock.calls[0]![1](event);
  expect(event).toMatchObject({ severity: "error", unhandled: true });
  expect(event.addMetadata).toHaveBeenCalledWith("react", {
    componentStack: "at Inbox",
  });
  notify.mockImplementationOnce(() => {
    throw new Error("unavailable");
  });
  expect(() => reporter.reportRenderError(new Error("boom"))).not.toThrow();
});

it("does not capture clicks, log text, request data, raw errors, history state or signed resource URLs", async () => {
  (await load()).initErrorReporter(route);
  const config = start.mock.calls[0]![0];
  expect(config).toMatchObject({
    collectUserIp: false,
    trackInlineScripts: false,
    enabledBreadcrumbTypes: ["navigation", "request", "error"],
  });
  const event = {
    context: "private",
    request: {
      headers: { cookie: "private" },
      body: "private",
      url: "/devices/private?secret=private",
    },
    getUser: () => ({ email: "private" }),
    setUser: vi.fn(),
    clearMetadata: vi.fn(),
    errors: [
      { errorClass: "TypeError", errorMessage: "private" },
      { errorClass: "private@example.org", errorMessage: "cause private" },
    ],
  };
  expect(config.onError(event)).toBe(true);
  expect(event.context).toBe("/devices/:id");
  expect(event.errors.map((error) => error.errorClass)).toEqual([
    "TypeError",
    "Error",
  ]);
  expect(JSON.stringify(event)).not.toContain("private");
  expect(event.setUser).toHaveBeenCalledWith(undefined);
  expect(event.clearMetadata).toHaveBeenCalledWith(
    "unhandledrejection handler",
  );
  const metadata = {
    state: { name: "private" },
    prevState: "private",
    title: "private",
    from: "/devices/private#private",
    to: "/devices/private?q=private",
  };
  expect(config.onBreadcrumb({ metadata })).toBe(true);
  expect(metadata).toEqual({ from: "/devices/:id", to: "/devices/:id" });
  expect(
    config.onBreadcrumb({ metadata: { url: "https://example.org/private" } }),
  ).toBe(false);
  const history = {
    from: { token: "private" },
    to: new URL("https://example.org/devices/private?token=private#private"),
    url: ["private"],
  };
  expect(config.onBreadcrumb({ metadata: history })).toBe(true);
  expect(history).toEqual({ to: "/devices/:id" });
  const request = { url: "/api/contacts/private?search=private" };
  expect(config.onBreadcrumb({ metadata: request })).toBe(true);
  expect(request.url).toBe(window.location.origin + "/api/contacts");
  const perf = performanceStart.mock.calls[0]![0];
  expect(perf.sendPageAttributes).toEqual({
    title: false,
    referrer: false,
    url: false,
  });
  expect(
    perf.routingProvider.resolveRoute(new URL("https://example.org/private")),
  ).toBe("/devices/:id");
  expect(
    perf.networkRequestCallback({ url: "/api/contacts/private?q=private" }).url,
  ).toBe(request.url);
  expect(
    perf.networkRequestCallback({ url: "https://example.org/private" }),
  ).toBeNull();
  expect(
    config.onError({
      errors: [
        {
          errorMessage:
            "Failed to fetch dynamically imported module: /chunk.js",
        },
      ],
    }),
  ).toBe(false);
});

it("scrubs a calendar invitation from current and previous navigation URLs", () => {
  const token = "#" + "x".repeat(43);
  const path = "/calendar/confirm";
  const metadata = {
    from: path + token,
    to: "https://example.com" + path + token,
    url: "/api/public/calendar/confirm?test=1",
    extra: true,
  };
  stripBreadcrumbUrls(metadata);
  expect(metadata).toEqual({
    from: path,
    to: "https://example.com" + path,
    url: "/api/public/calendar/confirm",
    extra: true,
  });
});
