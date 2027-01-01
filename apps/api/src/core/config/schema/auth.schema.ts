import { z } from "zod";
import { optionalEnv } from "./primitives";

export const authSchema = z.object({
  // ── JWT / session ─────────────────────────────────────────────────────────
  JWT_SECRET: z
    .string()
    .min(32, "JWT_SECRET must be at least 32 characters for security"),
  JWT_EXPIRES_IN: z.string().default("15m"),
  REFRESH_TOKEN_EXPIRES_IN: z.string().default("30d"),
  COOKIE_DOMAIN: z.string().optional(),
  // Optional: enables "Sign in with Google" — the backend verifies the Google
  // ID token's audience against this client id (no client secret needed).
  GOOGLE_CLIENT_ID: z.string().optional(),
  // The internal admin panel (apps/admin). ADMIN_ORIGIN is the only origin
  // `/api/admin` answers to; unset, it is https://adm.kacto.digital in
  // production and staging and http://localhost:4002 elsewhere.
  ADMIN_ORIGIN: optionalEnv(z.string().url()),
  // The Google client id the admin sign-in accepts as audience; unset, the
  // dashboard's GOOGLE_CLIENT_ID.
  ADMIN_GOOGLE_CLIENT_ID: optionalEnv(z.string()),

  // ── Password reset / e-mail verification ──────────────────────────────────
  // FRONTEND_URL builds the reset link emailed to the user.
  FRONTEND_URL: z.string().url().default("http://localhost:3000"),
  PASSWORD_RESET_TOKEN_TTL_MINUTES: z.coerce
    .number()
    .int()
    .positive()
    .default(60),
  EMAIL_VERIFICATION_PIN_TTL_MINUTES: z.coerce
    .number()
    .int()
    .positive()
    .default(15),
});
