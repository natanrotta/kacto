import type { UserAvatarRef } from "@kacto/shared-types";

/** Authenticated identity with optional active account and authorized seats. */
export interface AuthUser {
  accounts?: import("@kacto/shared-types").AccountSeatDTO[];
  active?: import("@kacto/shared-types").AccountSeatDTO;
  id: string;
  name: string;
  email: string;
  /** Whether the user confirmed control of their e-mail. Always true for a
   *  logged-in user reaching the app (the `/verify-email` gate flips it
   *  before a full session is issued). */
  emailVerified: boolean;
  /** `false` for a Google-only account: there is no password to change. */
  hasPassword: boolean;
  /** The illustration the user shows, picked in the profile. */
  avatarRef: UserAvatarRef;
  language: string;
  notificationsMuted?: boolean;
}

/**
 * A completed sign-in. The session credential itself is the httpOnly
 * access cookie set by the server — JS never sees or stores the JWT,
 * so the session carries only the authenticated user.
 */
export interface AuthSession {
  user: AuthUser;
}

export interface SignInInput {
  email: string;
  password: string;
}

export interface SignUpInput {
  name: string;
  email: string;
  password: string;
  /** UI locale at signup time. Persisted as `user.language`. Falls back to
   *  the backend default when omitted. */
  language?: string;
}

/** Returned by `signUp`. The account is created unverified — the caller
 *  routes the user to `/verify-email` to confirm the PIN. */
export interface SignUpResult {
  kind: "verify-email";
  email: string;
}

export interface GoogleSignInInput {
  remember?: boolean;
  credential: string;
  /** Same semantics as SignUpInput.language. */
  language?: string;
}

export interface RequestPasswordResetInput {
  email: string;
}

export interface ResetPasswordInput {
  token: string;
  password: string;
}

export interface UpdateProfileInput {
  notificationsMuted?: boolean;
  name?: string;
  email?: string;
  language?: string;
  avatarRef?: UserAvatarRef;
}
