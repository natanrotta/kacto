import { randomUUID } from "node:crypto";
import type { AdminSessionDTO, AdminUserDTO } from "@kacto/shared-types";
import type { IJwtProvider } from "@shared/provider";
import { supportIdentity } from "@shared/util/support-identity";
import type { User } from "@modules/user/domain/entity/user.entity";
import {
  JWT_SCOPES,
  SUPPORT_TOKEN_TTL_SECONDS,
} from "@modules/auth/constant/jwt-scopes";

export const toAdminUser = (user: User): AdminUserDTO => ({
  id: user.id,
  name: user.name,
  email: user.email,
  isSupport: user.isSupport,
});

/** `token` goes to the HttpOnly cookie and nowhere else. */
export type IssuedAdminSession = AdminSessionDTO & { token: string };

export function issueAdminSession(
  jwt: IJwtProvider,
  user: User,
  googleId: string,
): IssuedAdminSession {
  // The session id doubles as the nonce every write sends back.
  const csrfToken = randomUUID();
  const { token, expiresAt } = jwt.signScoped(
    {
      sessionId: csrfToken,
      supportIdentity: supportIdentity(googleId),
      userId: user.id,
      tokenVersion: user.tokenVersion,
    },
    JWT_SCOPES.Support,
    SUPPORT_TOKEN_TTL_SECONDS,
  );
  return {
    token,
    csrfToken,
    expiresAt: expiresAt.toISOString(),
    user: toAdminUser(user),
  };
}
