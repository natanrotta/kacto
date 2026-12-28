import type { Request, Response } from "express";
import type { PlatformFeature } from "@pingo/shared-types";
import { ForbiddenError } from "@shared/error";
import {
  requireAccountAdmin,
  requireFeature,
  requireFieldAccess,
  requireTagAccess,
} from "./account-access";

describe("requireFeature", () => {
  const refused = (
    guard: ReturnType<typeof requireFeature>,
    active?: { role: "ADMIN" | "USER"; features: PlatformFeature[] },
  ): boolean => {
    const next = vi.fn();
    void guard({ auth: { active } } as Request, {} as Response, next);
    expect(next).toHaveBeenCalledTimes(1);
    return next.mock.calls[0]![0] instanceof ForbiddenError;
  };

  it("lets only active admins manage account branding, even without PUBLIC_API", () => {
    expect(refused(requireAccountAdmin)).toBe(true);
    expect(
      refused(requireAccountAdmin, { role: "USER", features: ["PUBLIC_API"] }),
    ).toBe(true);
    expect(refused(requireAccountAdmin, { role: "ADMIN", features: [] })).toBe(
      false,
    );
  });

  it("needs one of the modules", () => {
    const guard = requireFeature(["CONTACTS", "PIPELINE"]);
    expect(refused(guard, { role: "USER", features: ["PIPELINE"] })).toBe(
      false,
    );
    expect(refused(guard, { role: "ADMIN", features: ["TAGS"] })).toBe(true);
    expect(refused(guard)).toBe(true);
  });

  it("for the ADMINs, refuses a USER who has the module", () => {
    const guard = requireFeature("DEVICE_WEBHOOKS", true);
    const features: PlatformFeature[] = ["DEVICE_WEBHOOKS"];
    expect(refused(guard, { role: "USER", features })).toBe(true);
    expect(refused(guard, { role: "ADMIN", features })).toBe(false);
    expect(refused(guard, { role: "ADMIN", features: [] })).toBe(true);
  });
});

describe("field filter permissions", () => {
  it.each([
    [["CONTACTS"], ["contact"], false],
    [["PIPELINE"], ["deal"], false],
    [["CONTACTS"], ["contact", "deal"], true],
    [["PIPELINE"], ["contact", "deal"], true],
    [["CONTACTS", "PIPELINE"], ["contact", "deal"], false],
  ] as const)(
    "checks %j against fields from %j",
    (features, sources, denied) => {
      const next = vi.fn();
      const fields = { conditions: sources.map((kind) => ({ kind })) };
      void requireFieldAccess(
        {
          auth: { active: { features } },
          body: { fields },
        } as unknown as Request,
        {} as Response,
        next,
      );
      expect(next).toHaveBeenCalledTimes(1);
      expect(next.mock.calls[0]![0] instanceof ForbiddenError).toBe(denied);
    },
  );
});

describe("tag pickers", () => {
  it.each([
    ["GET", "/selected", true, false],
    ["GET", "/page", true, false],
    ["GET", "/selected", false, true],
    ["GET", "/page", false, true],
    ["POST", "/", true, true],
    ["PATCH", "/id", true, true],
    ["DELETE", "/id", true, true],
  ] as const)(
    "checks %s %s with option access %s",
    (method, url, tagOptions, denied) => {
      const next = vi.fn();
      void requireTagAccess(
        {
          method,
          url,
          auth: { active: { features: [], tagOptions } },
        } as unknown as Request,
        {} as Response,
        next,
      );
      expect(next).toHaveBeenCalledTimes(1);
      expect(next.mock.calls[0]![0] instanceof ForbiddenError).toBe(denied);
    },
  );
});
