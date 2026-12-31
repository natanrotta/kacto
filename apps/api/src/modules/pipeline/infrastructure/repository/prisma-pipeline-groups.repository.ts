import { readNavigation } from "./pipeline-navigation";
import { injectable } from "tsyringe";
import { prisma } from "@core/database/prisma/prisma-client";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { bulkClient, inTransaction } from "@core/database/transaction";
import {
  Prisma,
  type pipeline_group as PrismaPipelineGroup,
} from "@generated/prisma/client";
import { PipelineGroup } from "@modules/pipeline/domain/entity/pipeline-group.entity";
import {
  type CreatePipelineGroupData,
  DEFAULT_PIPELINE_GROUP,
  type IPipelineGroupsRepository,
} from "@modules/pipeline/domain/repository/pipeline-groups-repository.interface";
import { pipelineGroupNameTaken } from "@modules/pipeline/domain/value-object/pipeline-errors";

const isNameTaken = (error: unknown): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError &&
  error.code === "P2002";

@injectable()
export class PrismaPipelineGroupsRepository implements IPipelineGroupsRepository {
  private toEntity(row: PrismaPipelineGroup): PipelineGroup {
    return new PipelineGroup({
      id: row.id,
      accountId: row.account_id,
      name: row.name,
      color: row.color,
      emoji: row.emoji,
      isDefault: row.is_default,
      position: row.position,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });
  }

  navigation = readNavigation;

  async findById(accountId: string, id: string): Promise<PipelineGroup | null> {
    try {
      const row = await bulkClient().pipeline_group.findFirst({
        where: { id, account_id: accountId, deleted_at: null },
      });
      return row ? this.toEntity(row) : null;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async ensureDefault(accountId: string): Promise<PipelineGroup> {
    const db = bulkClient();
    try {
      const found = await db.pipeline_group.findFirst({
        where: { account_id: accountId, is_default: true },
      });
      if (found) return this.toEntity(found);
      const { name, color, emoji } = DEFAULT_PIPELINE_GROUP;
      // Two first visits at once: one insert wins, `pipeline_group_default_key`
      // turns the other into nothing. A group already named like the default
      // one (`pipeline_group_name_key`) becomes it.
      await db.$executeRaw`
        INSERT INTO pipeline_group (account_id, name, color, emoji, is_default, position)
        VALUES (${accountId}, ${name}, ${color}::tag_color, ${emoji}, true, 0)
        ON CONFLICT DO NOTHING`;
      await db.$executeRaw`
        UPDATE pipeline_group SET is_default = true, updated_at = now()
        WHERE account_id = ${accountId} AND deleted_at IS NULL AND lower(name) = lower(${name})
          AND NOT EXISTS (
            SELECT 1 FROM pipeline_group
            WHERE account_id = ${accountId} AND is_default)`;
      const row = await db.pipeline_group.findFirstOrThrow({
        where: { account_id: accountId, is_default: true },
      });
      return this.toEntity(row);
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async create(
    accountId: string,
    data: CreatePipelineGroupData,
  ): Promise<PipelineGroup> {
    try {
      const last = await prisma.pipeline_group.aggregate({
        where: { account_id: accountId },
        _max: { position: true },
      });
      const row = await prisma.pipeline_group.create({
        data: {
          account_id: accountId,
          ...data,
          position: (last._max.position ?? -1) + 1,
        },
      });
      return this.toEntity(row);
    } catch (error) {
      // `pipeline_group_name_key` is the only unique a new group can break.
      if (isNameTaken(error)) throw pipelineGroupNameTaken();
      throw mapPrismaError(error);
    }
  }

  async update(
    accountId: string,
    id: string,
    changes: Partial<CreatePipelineGroupData>,
  ): Promise<PipelineGroup | null> {
    try {
      const row = await prisma.pipeline_group.update({
        where: {
          deleted_at: null,
          id_account_id: { id, account_id: accountId },
        },
        data: changes,
      });
      return this.toEntity(row);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === "P2025"
      ) {
        return null;
      }
      if (isNameTaken(error)) throw pipelineGroupNameTaken();
      throw mapPrismaError(error);
    }
  }

  async delete(
    accountId: string,
    id: string,
    defaultGroupId: string,
  ): Promise<boolean> {
    try {
      return await inTransaction(async (tx) => {
        const [group] = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM pipeline_group
          WHERE id = ${id} AND account_id = ${accountId} AND NOT is_default AND deleted_at IS NULL
            AND id <> ${defaultGroupId}
          FOR UPDATE`;
        if (!group) return false;
        // Serialize concurrent appends before reading the destination tail.
        const [target] = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM pipeline_group
          WHERE account_id = ${accountId} AND id = ${defaultGroupId} AND is_default
          FOR UPDATE`;
        if (!target) return false;
        await tx.$executeRaw`
          WITH moving AS (
            SELECT id, row_number() OVER (ORDER BY position, created_at, id) AS ordinal
            FROM pipeline WHERE account_id = ${accountId} AND group_id = ${id}
          ), tail AS (
            SELECT coalesce(max(position), -1) AS last_position
            FROM pipeline WHERE account_id = ${accountId} AND group_id = ${defaultGroupId}
          )
          UPDATE pipeline AS p
          SET group_id = ${defaultGroupId}, updated_at = now(),
              position = (tail.last_position + moving.ordinal)::int
          FROM moving, tail
          WHERE p.id = moving.id AND p.account_id = ${accountId} AND p.group_id = ${id}`;
        await tx.pipeline_group.update({
          where: { id, account_id: accountId },
          data: { deleted_at: new Date() },
        });
        return true;
      });
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
}
