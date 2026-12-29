import { prisma } from "@core/database/prisma/prisma-client";
import type {
  IPlatformRepository,
  FeatureTransaction,
} from "../../domain/repository/platform-repository.interface";
export class PlatformRepository implements IPlatformRepository {
  transaction<T>(
    userId: string,
    accountId: string,
    write: boolean,
    work: (tx: FeatureTransaction) => Promise<T>,
  ): Promise<T> {
    return prisma.$transaction(async (tx) => {
      const operator = await tx.$queryRaw<
        { user_id: string }[]
      >`SELECT user_id FROM platform_operator WHERE user_id=${userId} FOR SHARE`;
      return work({
        operator: operator.length > 0,
        async read() {
          // Prisma reads the account and its features in separate statements.
          // Serialize writers before either read, including the no-op path that
          // returns without the version-checked update below.
          if (write) {
            await tx.$queryRaw`SELECT id FROM account WHERE id=${accountId} AND deleted_at IS NULL FOR NO KEY UPDATE`;
          }
          const account = await tx.account.findFirst({
            where: { id: accountId, deleted_at: null },
            select: {
              name: true,
              feature_version: true,
              features: { select: { key: true } },
            },
          });
          if (!account) return null;
          const history =
            account.feature_version > 0
              ? await tx.account_feature_change.findUnique({
                  where: {
                    account_id_version: {
                      account_id: accountId,
                      version: account.feature_version,
                    },
                  },
                  select: { previous: true },
                })
              : null;
          return {
            name: account.name,
            version: account.feature_version,
            keys: account.features.map((f) => f.key),
            previous: history?.previous ?? null,
          };
        },
        async impact(revoked) {
          const where = {
            account_id: accountId,
            features: { some: { key: { in: revoked } } },
          };
          const affectedMembers = await tx.account_membership.count({ where });
          const affectedInvitations = await tx.account_invite.count({
            where: {
              ...where,
              status: "PENDING",
              expires_at: { gt: new Date() },
            },
          });
          return { affectedMembers, affectedInvitations };
        },
        async commit(version, change) {
          const where = { account_id: accountId, key: { in: change.revoked } };
          const updated = await tx.account.updateMany({
            where: {
              id: accountId,
              feature_version: version,
              deleted_at: null,
            },
            data: { feature_version: { increment: 1 } },
          });
          if (!updated.count) return false;
          await tx.account_membership_feature.deleteMany({ where });
          await tx.account_invite_feature.deleteMany({ where });
          await tx.account_feature.deleteMany({
            where: { account_id: accountId, key: { in: change.removed } },
          });
          if (change.added.length)
            await tx.account_feature.createMany({
              data: change.added.map((key) => ({ key, account_id: accountId })),
            });
          await tx.account_feature_change.create({
            data: {
              account_id: accountId,
              version: version + 1,
              operator_id: userId,
              previous: change.previous,
              selected: change.selected,
            },
          });
          return true;
        },
      });
    });
  }
}
