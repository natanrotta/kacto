import { injectable } from "tsyringe";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import {
  bulkClient,
  retryDeadlock,
  withBulkItem,
} from "@core/database/transaction";
import { ConflictError, ErrorCodes } from "@shared/error";
import {
  Prisma,
  type marketplace_application as ApplicationRow,
} from "@generated/prisma/client";
import {
  type AppliedPart,
  MarketplaceApplication,
} from "@modules/marketplace/domain/entity/marketplace-application.entity";
import type {
  ApplyRequest,
  IMarketplaceApplicationsRepository,
  LastApplication,
} from "@modules/marketplace/domain/repository/marketplace-applications-repository.interface";

// Two different kits may share pieces. Resolve and write their names in order
// within an account, without blocking installations on other accounts.
const lockCatalog = (tx: Prisma.TransactionClient, accountId: string) =>
  tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`marketplace:${accountId}`}, 0))`;

@injectable()
export class PrismaMarketplaceApplicationsRepository implements IMarketplaceApplicationsRepository {
  private toEntity(row: ApplicationRow): MarketplaceApplication {
    return new MarketplaceApplication({
      id: row.id,
      modelKey: row.model_key,
      createdAt: row.created_at,
      uninstalledAt: row.uninstalled_at,
      parts: row.parts as unknown as AppliedPart[],
    });
  }

  async lastByModel(accountId: string): Promise<LastApplication[]> {
    try {
      const rows = await prisma.$queryRaw<
        { model_key: string; created_at: Date; name: string | null }[]
      >`
        SELECT DISTINCT ON (a.model_key) a.model_key, a.created_at, u.name
        FROM marketplace_application a
        LEFT JOIN "user" u ON u.id = a.user_id AND u.deleted_at IS NULL
        WHERE a.account_id = ${accountId} AND a.uninstalled_at IS NULL
        ORDER BY a.model_key, a.created_at DESC, a.id DESC`;
      return rows.map((row) => ({
        modelKey: row.model_key,
        at: row.created_at,
        by: row.name,
      }));
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async latest(
    accountId: string,
    modelKey: string,
    includeInactive = false,
  ): Promise<MarketplaceApplication | null> {
    try {
      const row = await bulkClient().marketplace_application.findFirst({
        where: {
          account_id: accountId,
          model_key: modelKey,
          ...(!includeInactive && { uninstalled_at: null }),
        },
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
      });
      return row && this.toEntity(row);
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async uninstall(accountId: string, modelKey: string): Promise<void> {
    try {
      await prisma.$transaction(async (tx) => {
        await lockCatalog(tx, accountId);
        // Older accounts may have applied the same model more than once.
        await tx.marketplace_application.updateMany({
          where: {
            account_id: accountId,
            model_key: modelKey,
            uninstalled_at: null,
          },
          data: { uninstalled_at: new Date() },
        });
      });
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async applyOnce(
    request: ApplyRequest,
    write: (previous: AppliedPart[]) => Promise<AppliedPart[]>,
  ): Promise<MarketplaceApplication> {
    try {
      return await retryDeadlock(() =>
        withBulkItem(async (tx) => {
          await lockCatalog(tx, request.accountId);
          const done = await this.find(request);
          if (done) return done;
          const previous = await this.latest(
            request.accountId,
            request.modelKey,
            true,
          );
          if (previous?.active)
            throw new ConflictError(
              "Model already installed",
              undefined,
              ErrorCodes.MARKETPLACE_ALREADY_INSTALLED,
            );
          const { id } = await tx.marketplace_application.create({
            data: {
              account_id: request.accountId,
              user_id: request.userId,
              model_key: request.modelKey,
              request_id: request.requestId,
              parts: [],
            },
            select: { id: true },
          });
          const parts = await write(previous?.toJSON().parts ?? []);
          const row = await tx.marketplace_application.update({
            where: { id },
            data: { parts: parts as unknown as Prisma.InputJsonValue },
          });
          return this.toEntity(row);
        }),
      );
    } catch (error) {
      const isRepeated =
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2002";
      const done = isRepeated ? await this.find(request) : null;
      if (done) return done;
      throw mapPrismaError(error);
    }
  }

  private async find(
    request: ApplyRequest,
  ): Promise<MarketplaceApplication | null> {
    const row = await bulkClient().marketplace_application.findUnique({
      where: {
        account_id_model_key_request_id: {
          account_id: request.accountId,
          model_key: request.modelKey,
          request_id: request.requestId,
        },
      },
    });
    return row && this.toEntity(row);
  }
}
