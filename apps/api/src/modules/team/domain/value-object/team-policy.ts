import { normalizeSeatFeatures } from "@pingo/shared-types";
import {
  BadRequestError,
  ConflictError,
  ForbiddenError,
  TooManyRequestsError,
} from "@shared/error";
import type { Invite } from "../invitation";
type Admin = { owner: boolean; features: readonly string[] };
type Role = Invite["role"];
type PriorInvite = { role: Role; updatedAt: Date; expiresAt: Date };

export function requireAdmin(seat: Admin | null): Admin {
  if (!seat) throw new ForbiddenError("Admin required");
  return seat;
}
export function checkRole(sender: Admin, role: Role) {
  if (role === "ADMIN" && !sender.owner)
    throw new ForbiddenError("Owner required");
}
export function checkNewMember(alreadyMember: boolean) {
  if (alreadyMember) throw new ConflictError("Already a member");
}
function grantsOf(sender: Admin, requested: string[], message: string) {
  const features = normalizeSeatFeatures(requested);
  if (
    features.length !== requested.length ||
    features.some((key) => !sender.features.includes(key))
  )
    throw new BadRequestError(message);
  return features;
}
export function invitationPlan(sender: Admin, input: Invite, now: Date) {
  checkRole(sender, input.role);
  const grants = grantsOf(sender, input.features, "Invalid feature selection");
  return {
    email: input.email.trim().toLowerCase(),
    features: input.role === "USER" ? grants : [],
    expiresAt: new Date(now.getTime() + 7 * 86400000),
  };
}
export function replaceInvitation(
  sender: Admin,
  prior: PriorInvite,
  now: Date,
) {
  checkRole(sender, prior.role);
  const delay = prior.updatedAt.getTime() + 60000 - now.getTime();
  if (delay > 0)
    throw new TooManyRequestsError("Wait one minute", {
      retryAfter: Math.ceil(delay / 1000),
    });
  return prior.expiresAt <= now ? "EXPIRED" : "REVOKED";
}
export function membershipPlan(
  sender: Admin,
  actorId: string,
  target: { userId: string; role: Role } | null,
  action: "REMOVE" | "TRANSFER" | "UPDATE",
  role: Role,
  grants: string[],
) {
  const transfer = action === "TRANSFER";
  if (
    !target ||
    target.userId === actorId ||
    (!sender.owner && (target.role === "ADMIN" || role === "ADMIN" || transfer))
  )
    throw new ForbiddenError("Not permitted");
  const features = grantsOf(sender, grants, "Invalid grants");
  return {
    userId: target.userId,
    transfer,
    role: transfer ? ("ADMIN" as const) : role,
    remove: action === "REMOVE",
    features: action === "UPDATE" && role === "USER" ? features : [],
  };
}
