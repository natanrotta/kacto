import type { AdminSessionDTO, SupportChallengeDTO } from "@kacto/shared-types";
import { httpClient } from "@/core/http/httpClient";

/** The panel's sign-in: a Google credential, then the PIN e-mailed for it. */
export const authRepository = {
  googleSignIn: (credential: string): Promise<SupportChallengeDTO> =>
    httpClient.post("/admin/auth/google", { credential }),
  resendPin: (challengeId: string): Promise<SupportChallengeDTO> =>
    httpClient.post("/admin/auth/pin/resend", { challengeId }),
  verifyPin: (challengeId: string, pin: string): Promise<AdminSessionDTO> =>
    httpClient.post("/admin/auth/pin/verify", { challengeId, pin }),
  getMe: (): Promise<AdminSessionDTO> => httpClient.get("/admin/auth/me"),
  signOut: (): Promise<null> => httpClient.post("/admin/auth/sign-out"),
};
