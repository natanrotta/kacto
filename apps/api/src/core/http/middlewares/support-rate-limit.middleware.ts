import rateLimit from "express-rate-limit";
import { env } from "../../config";
import { i18n } from "@shared/i18n";
import { ErrorCodes } from "@shared/error";
import { createRateLimitStore } from "./rate-limit-store";

/**
 * The admin panel's budget, keyed by the support user and never by an account:
 * a support session reads across accounts, so its pace is capped.
 * `supportAuthMiddleware()` runs it right after a successful check, so every
 * guarded route is covered without mounting a limiter of its own.
 */
export const supportRateLimit = rateLimit({
  windowMs: env.RATE_LIMIT_SUPPORT_WINDOW_MS,
  max: env.RATE_LIMIT_SUPPORT_MAX,
  store: createRateLimitStore("support"),
  // A panel that reads everyone's data stops when its counter cannot be read.
  passOnStoreError: false,
  keyGenerator: (req) =>
    "support:" + (req.adminAuth?.userId ?? req.ip ?? "anonymous"),
  handler: (req, res) => {
    const locale = req.locale || "pt-BR";
    const message = i18n.t(`errors:${ErrorCodes.RATE_LIMIT}`, { lng: locale });
    res.status(429).json({
      ok: false,
      error: { message, code: ErrorCodes.RATE_LIMIT },
    });
  },
  standardHeaders: true,
  legacyHeaders: false,
  validate: { ip: false, keyGeneratorIpFallback: false },
});
