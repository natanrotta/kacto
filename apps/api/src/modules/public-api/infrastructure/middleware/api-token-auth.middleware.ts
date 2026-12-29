import { Request, Response, NextFunction } from "express";
import { container } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import {
  apiTokenCacheKey,
  hashApiToken,
} from "@modules/account/application/service/api-token.generator";
import type { ApiAccess } from "@modules/account/domain/entity/api-token.entity";
import type { IApiTokenRepository } from "@modules/account/domain/repository/api-token-repository.interface";
import type { AppConfig } from "@shared/provider/app-config.interface";
import type { ICacheProvider } from "@shared/provider/cache-provider.interface";
import type { ILoggerProvider } from "@shared/provider/logger-provider.interface";
import { UnauthorizedError } from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";

/**
 * Auth guard of `/api/v1` and `/api/mcp`. Resolves `Authorization: Bearer pgo_…`
 * to the token's account and the agents it may connect as, in `req.apiAuth`:
 *
 *  - no Bearer header        → 401 API_TOKEN_MISSING
 *  - unknown OR revoked token → 401 API_TOKEN_INVALID (indistinguishable)
 *
 * Only the last-used throttle lives in Redis. Even a complete stale entry
 * from an older deployment must never grant access.
 */
export function apiTokenAuthMiddleware() {
  const cache = container.resolve<ICacheProvider>(DI_TOKENS.CacheProvider);
  const repository = container.resolve<IApiTokenRepository>(
    DI_TOKENS.ApiTokenRepository,
  );
  const config = container.resolve<AppConfig>(DI_TOKENS.AppConfig);
  const logger = container.resolve<ILoggerProvider>(DI_TOKENS.LoggerProvider);

  const authenticate = async (tokenHash: string): Promise<ApiAccess> => {
    const key = apiTokenCacheKey(tokenHash);
    const stamped = await cache.get<unknown>(key).catch(() => null);
    const token = await repository.findActiveByHash(tokenHash);
    if (!token) throw invalidToken();
    if (stamped === true) return token.access;

    await cache
      .set(key, "true", config.CACHE_API_TOKEN_TTL_SECONDS)
      .catch(() => {});
    // A revoke or a permission change may have raced the cache write.
    const current = await repository.findActiveByHash(tokenHash);
    if (!current) {
      await cache.delete(key).catch(() => {});
      throw invalidToken();
    }
    void repository.touchLastUsed(current.id).catch(() => {
      logger.warn({ tokenId: current.id }, "api token last-used stamp failed");
    });
    return current.access;
  };

  return async (
    req: Request,
    _res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const [, token] = /^Bearer +(\S+)\s*$/.exec(
        req.headers.authorization ?? "",
      ) ?? [undefined, undefined];
      if (!token) {
        throw new UnauthorizedError(
          "Missing API token",
          undefined,
          ErrorCodes.API_TOKEN_MISSING,
        );
      }
      req.apiAuth = await authenticate(hashApiToken(token));
      next();
    } catch (error) {
      next(error);
    }
  };
}

const invalidToken = (): UnauthorizedError =>
  new UnauthorizedError(
    "Invalid API token",
    undefined,
    ErrorCodes.API_TOKEN_INVALID,
  );

/** The access of an authenticated request. Fails closed if the guard above was
 *  not mounted. */
export const requireAccess = (req: Request): ApiAccess => {
  if (!req.apiAuth) {
    throw new UnauthorizedError(
      "Missing API token",
      undefined,
      ErrorCodes.API_TOKEN_MISSING,
    );
  }
  return req.apiAuth;
};
