// Capability scopes for narrow-purpose JWTs. A scoped token is rejected by
// every route that doesn't explicitly opt in to it. Adding a new scope:
// declare it here, mint via `IJwtProvider.signScoped`, and gate the consumer
// route(s).
import { EMAIL_VERIFY_JWT_SCOPE } from "@kacto/shared-types";

export const JWT_SCOPES = {
  // Issued by sign-up to a freshly-registered (email+password) user whose
  // e-mail is not yet confirmed. Its payload carries `accountId: null`, so
  // `authMiddleware()` already rejects it on every account-bound route by
  // default — the only routes that accept it are the send/verify-PIN
  // endpoints gated by `emailVerificationAuthMiddleware()`. Value is shared
  // with the web client via `@kacto/shared-types` to prevent drift.
  EmailVerification: EMAIL_VERIFY_JWT_SCOPE,
  // The session of the admin panel, issued after Google + the e-mailed PIN.
  // Only `supportAuthMiddleware()` accepts it, and only from its own cookie.
  Support: "support:pin",
} as const;

// Absolute: there is no refresh, the support user signs in again.
export const SUPPORT_TOKEN_TTL_SECONDS = 60 * 60;

// The email-verify token must outlive the PIN itself so the user can request
// a fresh PIN (resend) without the session expiring underneath them. 60 min
// gives generous head-room over the 15-min PIN TTL.
export const EMAIL_VERIFICATION_TOKEN_TTL_SECONDS = 60 * 60;
