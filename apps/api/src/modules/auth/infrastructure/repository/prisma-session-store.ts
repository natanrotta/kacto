import { prisma } from "@core/database/prisma/prisma-client";
import { canReadFeatureOptions, effectiveFeatures } from "@pingo/shared-types";
import type { SessionStore, Seat } from "../../domain/repository/session-store";
export class PrismaSessionStore implements SessionStore {
  async revoke(id: string, userId: string) {
    await prisma.auth_session.deleteMany({ where: { id, user_id: userId } });
  }
  async read(
    id: string,
    userId: string,
    version: number,
    projection: "active" | "accounts" = "accounts",
  ) {
    // A single statement observes session, user and grants in one snapshot.
    // Keep the session row when an authenticated user still has to choose a seat.
    type Grant = {
      id: string | null;
      name: string;
      role: Seat["role"];
      owner: boolean;
      account: string[];
      membership: string[];
      language: string;
      selected: string | null;
    };
    const rows = await prisma.$queryRaw<Grant[]>`
      SELECT u.language,s.account_id AS selected, a.id,a.name,m.role::text AS role,m.is_owner AS owner,
        ARRAY(SELECT f.key FROM account_feature f WHERE f.account_id=a.id ORDER BY f.key) AS account,
        ARRAY(SELECT g.key FROM account_membership_feature g
          WHERE g.account_id=a.id AND g.membership_id=m.id ORDER BY g.key) AS membership
      FROM auth_session s
      JOIN "user" u ON u.id=s.user_id
      LEFT JOIN account_membership m ON m.user_id=s.user_id AND m.deleted_at IS NULL
        AND (${projection === "accounts"} OR m.account_id=s.account_id)
      LEFT JOIN account a ON a.id=m.account_id AND a.deleted_at IS NULL
      WHERE s.id=${id} AND s.user_id=${userId} AND s.token_version=${version}
        AND s.expires_at>${new Date()} AND u.deleted_at IS NULL AND u.status='ACTIVE'
        AND u.token_version=${version}
      ORDER BY m.account_id`;
    const first = rows[0];
    if (!first) return null;
    const accounts = rows.flatMap(
      ({ id, name, role, owner, account, membership }) => {
        if (!id) return [];
        const access = { role, account, membership };
        return [
          {
            id,
            name,
            role,
            owner,
            features: effectiveFeatures(access),
            tagOptions: canReadFeatureOptions(access, "TAGS"),
          },
        ];
      },
    );
    return {
      language: first.language,
      accounts,
      active: accounts.find((seat) => seat.id === first.selected),
    };
  }
  async select(id: string, userId: string, accountId: string) {
    const result = await prisma.auth_session.updateMany({
      where: {
        id,
        user_id: userId,
        expires_at: { gt: new Date() },
        user: {
          memberships: {
            some: {
              account_id: accountId,
              deleted_at: null,
              account: { deleted_at: null },
            },
          },
        },
      },
      data: { account_id: accountId },
    });
    return result.count === 1;
  }
  async rotate(hash: string, next: string, expires: Date) {
    const [session] = await prisma.$queryRaw<
      { userId: string; tokenVersion: number; sessionId: string }[]
    >`
 UPDATE auth_session s SET refresh_hash=${next},expires_at=${expires}
 FROM "user" u WHERE s.user_id=u.id AND s.refresh_hash=${hash} AND s.expires_at>now()
 AND s.token_version=u.token_version AND u.status='ACTIVE' AND u.deleted_at IS NULL
 RETURNING s.id AS "sessionId",s.user_id AS "userId",s.token_version AS "tokenVersion"`;
    return session ?? null;
  }
}
