import type { NextFunction, Request, RequestHandler, Response } from "express";
import { container } from "tsyringe";
import type { IJwtProvider } from "@shared/provider";
import type { IUserRepository } from "@modules/user/domain/repository/user-repository.interface";
import { ForbiddenError, UnauthorizedError } from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";
import { JWT_SCOPES } from "@modules/auth/constant/jwt-scopes";
import { supportIdentity } from "@shared/util/support-identity";
import { SUPPORT_COOKIE } from "../helpers/auth-cookies";
import { supportRateLimit } from "./support-rate-limit.middleware";

/**
 * The guard of the admin panel (`/api/admin`). The session is read from its
 * own cookie only (never a Bearer header) and every request checks again that
 * the user is still an active support user with the same token version and the
 * same Google identity: clearing `is_support`, bumping `token_version` or
 * unlinking Google ends the session at once.
 *
 * A write must also send the session nonce in `X-CSRF-Token`. The nonce lives
 * inside the signed token, so no cookie a sibling subdomain could set stands
 * in for it.
 *
 * A signed-in support user then goes through the support rate limit, keyed by
 * that user, before the route.
 */
export function supportAuthMiddleware(
  rateLimit: RequestHandler = supportRateLimit,
): RequestHandler {
  return async function supportGuard(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    try {
      const token: unknown = req.cookies?.[SUPPORT_COOKIE];
      if (typeof token !== "string" || !token)
        throw new UnauthorizedError(
          "No session",
          undefined,
          ErrorCodes.AUTH_NO_TOKEN,
        );
      const payload = container
        .resolve<IJwtProvider>("JwtProvider")
        .verify(token);
      if (
        payload.scope !== JWT_SCOPES.Support ||
        !payload.sessionId ||
        !payload.exp
      )
        throw new UnauthorizedError(
          "Token scope does not authorize this route",
          undefined,
          ErrorCodes.AUTH_TOKEN_INVALID,
        );

      const user = await container
        .resolve<IUserRepository>("UserRepository")
        .findById(payload.userId);
      if (!user || user.deletedAt !== null)
        throw new UnauthorizedError(
          "User not found",
          undefined,
          ErrorCodes.AUTH_TOKEN_INVALID,
        );
      if (user.tokenVersion !== payload.tokenVersion)
        throw new UnauthorizedError(
          "Token has been revoked",
          undefined,
          ErrorCodes.AUTH_TOKEN_REVOKED,
        );
      if (!user.isSupport)
        throw new ForbiddenError(
          "Support access required",
          undefined,
          ErrorCodes.AUTH_INSUFFICIENT_ROLE,
        );
      if (
        !user.isActive ||
        !user.googleId ||
        payload.supportIdentity !== supportIdentity(user.googleId)
      )
        throw new UnauthorizedError(
          "Inactive support identity",
          undefined,
          ErrorCodes.AUTH_TOKEN_REVOKED,
        );

      const nonce = req.headers["x-csrf-token"];
      const write = req.method !== "GET" && req.method !== "HEAD";
      if ((write || nonce !== undefined) && nonce !== payload.sessionId)
        throw new ForbiddenError(
          "Invalid CSRF token",
          undefined,
          ErrorCodes.CSRF_TOKEN_INVALID,
        );

      res.locals["supportSession"] = {
        csrfToken: payload.sessionId,
        expiresAt: new Date(payload.exp * 1000).toISOString(),
      };
      req.adminAuth = { userId: user.id, language: user.language };
    } catch (error) {
      next(error);
      return;
    }
    try {
      await rateLimit(req, res, next);
    } catch (error) {
      next(error);
    }
  };
}
