import rateLimit from "express-rate-limit";
import { env } from "../../config";
import { i18n } from "@shared/i18n";
import { ErrorCodes } from "@shared/error";
import { createRateLimitStore } from "./rate-limit-store";

/** Per-IP budget for unauthenticated requests such as the public waitlist. */
export const publicRateLimit = rateLimit({
  windowMs: env.RATE_LIMIT_PUBLIC_WINDOW_MS,
  max: env.RATE_LIMIT_PUBLIC_MAX,
  store: createRateLimitStore("public"),
  passOnStoreError: true,
  handler: (req, res) => {
    const locale = req.locale || "pt-BR";
    const message = i18n.t(`errors:${ErrorCodes.PUBLIC_RATE_LIMIT}`, {
      lng: locale,
    });
    res.status(429).json({
      ok: false,
      error: { message, code: ErrorCodes.PUBLIC_RATE_LIMIT },
    });
  },
  standardHeaders: true,
  legacyHeaders: false,
  // Project is behind `app.set("trust proxy", 1)` — opt out of the
  // upstream startup warning the other rate-limit middlewares also skip.
  validate: { ip: false, keyGeneratorIpFallback: false },
});
