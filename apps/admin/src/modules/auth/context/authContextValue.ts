import { createContext } from "react";
import type { AdminUserDTO, SupportChallengeDTO } from "@kacto/shared-types";

export interface AuthContextValue {
  user: AdminUserDTO | null;
  /** The session is still being restored from the cookie. */
  isLoading: boolean;
  isSubmitting: boolean;
  /** Trades a Google credential for a PIN challenge. Opens no session. */
  requestPin: (credential: string) => Promise<SupportChallengeDTO>;
  resendPin: (challengeId: string) => Promise<SupportChallengeDTO>;
  verifyPin: (challengeId: string, pin: string) => Promise<void>;
  signOut: () => Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);
