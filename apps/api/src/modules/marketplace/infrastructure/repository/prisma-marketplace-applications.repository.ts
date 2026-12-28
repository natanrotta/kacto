import { injectable } from "tsyringe";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { retryDeadlock, withBulkItem } from "@core/database/transaction";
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

@injectable()
export class PrismaMarketplaceApplicationsRepository implements IMarketplaceApplicationsRepository {
  private toEntity(row: ApplicationRow): MarketplaceApplication {
    return new MarketplaceApplication({
      id: row.id,
      modelKey: row.model_key,
      createdAt: row.created_at,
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
        WHERE a.account_id = ${accountId}
        ORDER BY a.model_key, a.created_at DESC`;
      return rows.map((row) => ({
        modelKey: row.model_key,
        at: row.created_at,
        by: row.name,
      }));
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async applyOnce(
    request: ApplyRequest,
    write: () => Promise<AppliedPart[]>,
  ): Promise<MarketplaceApplication> {
    try {
      const done = await this.find(request);
      if (done) return done;
      return await retryDeadlock(() =>
        withBulkItem(async (tx) => {
          // First the request: the same one at the same time waits here, on
          // the unique, until this transaction ends.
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
          const parts = await write();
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
    const row = await prisma.marketplace_application.findUnique({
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
