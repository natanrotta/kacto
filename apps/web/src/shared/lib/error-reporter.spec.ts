import { it, expect } from "vitest";
import { stripBreadcrumbUrls } from "./error-reporter";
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
