import {
  checkRole,
  invitationPlan,
  membershipPlan,
  replaceInvitation,
} from "./team-policy";
import { BadRequestError, ForbiddenError } from "@shared/error";
const admin = { owner: false, features: ["CONTACTS"] };
const owner = { ...admin, owner: true };
const target = { userId: "target", role: "USER" } as const;
const now = new Date(120000);
it("prevents elevating, transferring or replacing an administrator", () => {
  expect(() => checkRole(admin, "ADMIN")).toThrow(ForbiddenError);
  expect(() =>
    membershipPlan(admin, "actor", target, "UPDATE", "ADMIN", []),
  ).toThrow(ForbiddenError);
  expect(() =>
    membershipPlan(admin, "actor", target, "TRANSFER", "USER", []),
  ).toThrow(ForbiddenError);
  expect(() =>
    replaceInvitation(
      admin,
      { role: "ADMIN", expiresAt: now, updatedAt: new Date(0) },
      now,
    ),
  ).toThrow(ForbiddenError);
  expect(
    membershipPlan(owner, "actor", target, "TRANSFER", "USER", []),
  ).toMatchObject({ transfer: true, role: "ADMIN", features: [] });
});
it("preserves cooldown and rejects grants outside the account", () => {
  expect(() =>
    invitationPlan(
      owner,
      { role: "USER", email: "a@example.org", features: ["TAGS"] },
      now,
    ),
  ).toThrow(BadRequestError);
  const prior = {
    role: "USER",
    expiresAt: now,
    updatedAt: new Date(60001),
  } as const;
  expect(() => replaceInvitation(admin, prior, now)).toThrow("Wait one minute");
  expect(replaceInvitation(admin, prior, new Date(120001))).toBe("EXPIRED");
});
