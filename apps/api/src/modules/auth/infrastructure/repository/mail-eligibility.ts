import type { Prisma } from "@generated/prisma/client";
import { prisma } from "@core/database/prisma/prisma-client";

export async function currentAuthMail(
  kind: string,
  id: string,
  email: string,
  version?: number,
  challengeHash?: string,
) {
  if (version === undefined) return false;
  const user = { email, deleted_at: null, token_version: version };
  const pending = { id, expires_at: { gt: new Date() }, used_at: null };
  const select = { id: true };
  switch (kind) {
    case "reset":
      return !!(await prisma.password_reset_token.findFirst({
        where: {
          ...pending,
          user: { ...user, status: "ACTIVE", password: { not: null } },
        },
        select,
      }));
    case "verification":
      return !!(await prisma.email_verification_pin.findFirst({
        where: {
          ...pending,
          attempts: { lt: 5 },
          user: { ...user, email_verified: false },
        },
        select,
      }));
    case "login":
      return (
        !!challengeHash &&
        !!(await prisma.login_challenge.findFirst({
          where: {
            id,
            expires_at: pending.expires_at,
            attempts: { lt: 5 },
            consumed_at: null,
            token_version: version,
            code_hash: challengeHash,
            user: {
              ...user,
              status: "ACTIVE",
              email_verified: true,
              password: { not: null },
            },
          },
          select,
        }))
      );
    default:
      return false;
  }
}

export async function expireUndeliveredCode(
  tx: Prisma.TransactionClient,
  kind: string,
  id: string,
  challengeHash?: string,
) {
  const now = new Date();
  const pending = { id, used_at: null };
  switch (kind) {
    case "reset":
      await tx.password_reset_token.updateMany({
        where: pending,
        data: { used_at: now },
      });
      break;
    case "verification":
      await tx.email_verification_pin.updateMany({
        where: pending,
        data: { used_at: now },
      });
      break;
    case "login":
      if (!challengeHash) return;
      // Mail eligibility uses the API clock and consume uses Postgres. Truncate
      // before storing so TIMESTAMP(3) cannot round the expiry into the future.
      await tx.$executeRaw`
        UPDATE login_challenge
        SET expires_at = LEAST(
          ${now}::timestamp,
          date_trunc('milliseconds', clock_timestamp()::timestamp)
        )
        WHERE id = ${id} AND code_hash = ${challengeHash}
          AND consumed_at IS NULL AND expires_at > clock_timestamp()`;
      break;
  }
}
