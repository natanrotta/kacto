import type { RequestHandler } from "express";
import type { FieldFilterDTO, PlatformFeature } from "@pingo/shared-types";
import { ForbiddenError } from "@shared/error";
export const activeAccount: RequestHandler = (req, _res, next) => {
  const expected = req.get("X-Account-Id");
  if (
    !req.auth.active ||
    !req.auth.accountId ||
    req.auth.active.id !== req.auth.accountId ||
    (expected !== undefined && expected !== req.auth.accountId)
  )
    return next(new ForbiddenError("Select an authorized account"));
  next();
};
export const requireAccountAdmin: RequestHandler = (req, _res, next) =>
  req.auth.active?.role === "ADMIN" ? next() : next(new ForbiddenError());

/** The seat needs the feature (any of them, when more than one serves). */
export function requireFeature(
  key: PlatformFeature | PlatformFeature[],
  admin = false,
): RequestHandler {
  const keys = [key].flat();
  return function featureGuard(req, _res, next) {
    const seat = req.auth.active;
    if (
      !seat ||
      !keys.some((each) => seat.features.includes(each)) ||
      (admin && seat.role !== "ADMIN")
    )
      return next(new ForbiddenError("Module unavailable"));
    next();
  };
}

/** Runs after the list body is validated. A condition can read a related
 * record, so the module guard on the route alone is not sufficient. */
export const requireFieldAccess: RequestHandler = (req, _res, next) => {
  const fields: FieldFilterDTO | undefined = req.body.fields;
  const features = req.auth.active?.features;
  if (
    fields?.conditions.some(
      ({ kind }) =>
        !features?.includes(kind === "deal" ? "PIPELINE" : "CONTACTS"),
    )
  )
    return next(new ForbiddenError("Module unavailable"));
  next();
};

const manageTags = requireFeature("TAGS");
export const requireTagAccess: RequestHandler = (req, res, next) => {
  if (req.method === "GET" && req.auth.active?.tagOptions) return next();
  return manageTags(req, res, next);
};
