import type { Request, Response } from "express";
import { PLATFORM_FEATURES, type PlatformFeature } from "@pingo/shared-types";
import { ForbiddenError } from "@shared/error";
import {
  activeAccount,
  requireAccountAdmin,
  requireFeature,
  requireFieldAccess,
  requireTagAccess,
} from "./account-access";

describe("activeAccount", () => {
  it.each([
    ["a", "a", undefined, true],
    ["a", "a", "a", true],
    ["a", "a", "b", false],
    ["a", "b", "a", false],
    ["a", "b", undefined, false],
    ["b", undefined, "b", false],
    ["a", "a", "", false],
    ["", "", undefined, false],
  ] as const)(
    "account %s, seat %s, header %s",
    (accountId, seat, header, allowed) => {
      const next = vi.fn();
      const request = {
        auth: {
          accountId,
          active: seat === undefined ? undefined : { id: seat },
        },
        get: (name: string) => (name === "X-Account-Id" ? header : undefined),
      };
      void activeAccount(request as unknown as Request, {} as Response, next);
      expect(next).toHaveBeenCalledTimes(1);
      if (allowed) expect(next).toHaveBeenCalledWith();
      else expect(next).toHaveBeenCalledWith(expect.any(ForbiddenError));
    },
  );
});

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

  it.each(PLATFORM_FEATURES)(
    "enforces removal and admin scope for %s",
    (key) => {
      const features = PLATFORM_FEATURES.filter((feature) => feature !== key);
      for (const role of ["ADMIN", "USER"] as const) {
        expect(refused(requireFeature(key), { role, features })).toBe(true);
        expect(refused(requireFeature(key), { role, features: [key] })).toBe(
          false,
        );
        expect(
          refused(requireFeature(key, true), { role, features: [key] }),
        ).toBe(role !== "ADMIN");
      }
    },
  );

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
