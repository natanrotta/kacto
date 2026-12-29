import { createdBefore } from "@core/database/created-before";
import type { CreatedWindow } from "@shared/util/created-page";
import { injectable } from "tsyringe";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import type { Prisma } from "@generated/prisma/client";
import { ApiToken } from "@modules/account/domain/entity/api-token.entity";
import type {
  CreateApiTokenData,
  IApiTokenRepository,
} from "@modules/account/domain/repository/api-token-repository.interface";

// The hash is only returned when eviction of a revoked token needs it.
const TOKEN_FIELDS = {
  id: true,
  account_id: true,
  name: true,
  agent_access: true,
  agent_ids: true,
  token_prefix: true,
  last_used_at: true,
  created_at: true,
} as const satisfies Prisma.api_tokenSelect;
type PrismaApiToken = Prisma.api_tokenGetPayload<{
  select: typeof TOKEN_FIELDS;
}>;

@injectable()
export class PrismaApiTokenRepository implements IApiTokenRepository {
  private toEntity(row: PrismaApiToken): ApiToken {
    return new ApiToken({
      id: row.id,
      accountId: row.account_id,
      name: row.name,
      agentAccess: row.agent_access === "ALL" ? "all" : "selected",
      agentIds: row.agent_ids,
      tokenPrefix: row.token_prefix,
      lastUsedAt: row.last_used_at,
      createdAt: row.created_at,
    });
  }

  async list(
    accountId: string,
    { take, before }: CreatedWindow,
  ): Promise<ApiToken[]> {
    try {
      const rows = await prisma.api_token.findMany({
        where: {
          account_id: accountId,
          revoked_at: null,
          ...createdBefore(before),
        },
        take,
        select: TOKEN_FIELDS,
        orderBy: [{ created_at: "desc" }, { id: "desc" }],
      });
      return rows.map((row) => this.toEntity(row));
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async create(data: CreateApiTokenData): Promise<ApiToken> {
    try {
      const row = await prisma.api_token.create({
        select: TOKEN_FIELDS,
        data: {
          account_id: data.accountId,
          name: data.name,
          agent_access: data.agentAccess === "all" ? "ALL" : "SELECTED",
          agent_ids: data.agentIds,
          token_hash: data.tokenHash,
          token_prefix: data.tokenPrefix,
          created_by_user_id: data.createdByUserId,
        },
      });
      return this.toEntity(row);
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async revoke(accountId: string, id: string): Promise<string | null> {
    try {
      const [row] = await prisma.api_token.updateManyAndReturn({
        where: { id, account_id: accountId, revoked_at: null },
        data: { revoked_at: new Date() },
        select: { token_hash: true },
      });
      return row?.token_hash ?? null;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async findActiveByHash(tokenHash: string): Promise<ApiToken | null> {
    try {
      const row = await prisma.api_token.findFirst({
        select: TOKEN_FIELDS,
        where: {
          token_hash: tokenHash,
          revoked_at: null,
          account: { deleted_at: null },
        },
      });
      return row ? this.toEntity(row) : null;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async touchLastUsed(tokenId: string): Promise<void> {
    try {
      await prisma.api_token.update({
        select: { id: true },
        where: { id: tokenId },
        data: { last_used_at: new Date() },
      });
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
}
