import type { RetirePipelineDTO } from "@kacto/shared-types";
import { retirement, transfer } from "./pipeline-retirement";
import { ConflictError } from "@shared/error";
import { customFieldNotFound } from "@modules/custom-fields/domain/value-object/custom-field-errors";
import { CATALOG_BATCH } from "@shared/util/catalog-batch";
import { injectable } from "tsyringe";
import { appendDealsRemoved } from "@core/database/append-deals-removed";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { bulkClient, inTransaction } from "@core/database/transaction";
import {
  Prisma,
  type pipeline as PrismaPipeline,
} from "@generated/prisma/client";
import {
  type ChangeOrigin,
  inBatch,
} from "@modules/activity/domain/value-object/actor";
import { Pipeline } from "@modules/pipeline/domain/entity/pipeline.entity";
import type { PipelineStage } from "@modules/pipeline/domain/entity/pipeline-stage.entity";
import type {
  CreatePipelineData,
  UpdatePipelineData,
  IPipelinesRepository,
  MiddleStages,
} from "@modules/pipeline/domain/repository/pipelines-repository.interface";
import {
  pipelineGroupNotFound,
  pipelineNameTaken,
} from "@modules/pipeline/domain/value-object/pipeline-errors";
import { pipelineStageToEntity } from "./prisma-pipeline-stages.repository";

const isPrismaCode = (error: unknown, code: string): boolean =>
  error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;

@injectable()
export class PrismaPipelinesRepository implements IPipelinesRepository {
  private toEntity(row: PrismaPipeline): Pipeline {
    return new Pipeline({
      id: row.id,
      accountId: row.account_id,
      groupId: row.group_id,
      name: row.name,
      position: row.position,
      cardFields: row.card_fields,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });
  }

  async findById(accountId: string, id: string): Promise<Pipeline | null> {
    try {
      const row = await bulkClient().pipeline.findFirst({
        where: { id, account_id: accountId, deleted_at: null },
      });
      return row ? this.toEntity(row) : null;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async listNames(
    accountId: string,
    after?: string,
  ): Promise<{ id: string; name: string }[]> {
    try {
      const rows = await bulkClient().pipeline.findMany({
        take: CATALOG_BATCH,
        orderBy: { id: "asc" },
        where: {
          deleted_at: null,
          ...(after && { id: { gt: after } }),
          account_id: accountId,
        },
        select: { id: true, name: true },
      });
      return rows;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async countOwned(accountId: string, ids: string[]) {
    try {
      return await bulkClient().pipeline.count({
        where: { deleted_at: null, account_id: accountId, id: { in: ids } },
      });
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async reportPipelines(accountId: string, take: number) {
    try {
      const rows = await bulkClient().$queryRaw<
        { id: string; name: string; total: number }[]
      >`
        SELECT id, name, count(*) OVER ()::int AS total
        FROM pipeline WHERE deleted_at IS NULL AND account_id = ${accountId}
        ORDER BY position, created_at, id LIMIT ${take}`;
      return {
        items: rows.map(({ id, name }) => ({ id, name })),
        total: rows[0]?.total ?? 0,
      };
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async create(
    accountId: string,
    data: CreatePipelineData,
    middle: MiddleStages = [],
  ): Promise<{ pipeline: Pipeline; stages: PipelineStage[] }> {
    try {
      return await inTransaction(async (tx) => {
        const last = await tx.pipeline.aggregate({
          where: {
            deleted_at: null,
            account_id: accountId,
            group_id: data.groupId,
          },
          _max: { position: true },
        });
        const row = await tx.pipeline.create({
          data: {
            account_id: accountId,
            group_id: data.groupId,
            name: data.name,
            position: (last._max.position ?? -1) + 1,
          },
        });
        const stages = await tx.pipeline_stage.createManyAndReturn({
          data: Pipeline.initialStages(middle).map((stage) => ({
            ...stage,
            account_id: accountId,
            pipeline_id: row.id,
          })),
        });
        return {
          pipeline: this.toEntity(row),
          stages: stages
            .sort((a, b) => a.position - b.position)
            .map(pipelineStageToEntity),
        };
      });
    } catch (error) {
      // `pipeline_name_key` is the only unique a new pipeline can break, and
      // its group the only key it points to: a group deleted after the check.
      if (isPrismaCode(error, "P2002")) throw pipelineNameTaken();
      if (isPrismaCode(error, "P2003")) throw pipelineGroupNotFound();
      throw mapPrismaError(error);
    }
  }

  async update(
    accountId: string,
    id: string,
    changes: UpdatePipelineData,
  ): Promise<Pipeline | null> {
    try {
      return await inTransaction(async (tx) => {
        // Serialize partial edits so a concurrent change to restricted fields survives.
        const [current] = await tx.$queryRaw<
          { group_id: string; card_fields: string[] }[]
        >`
          SELECT group_id, card_fields FROM pipeline
          WHERE id = ${id} AND account_id = ${accountId} AND deleted_at IS NULL
          FOR NO KEY UPDATE`;
        if (!current) return null;
        let fields = changes.cardFields;
        if (fields) {
          // Pipeline-only editors leave the contact settings they cannot see intact.
          if (!changes.canEditContactFields)
            fields = fields.filter((key) => !key.startsWith("contact:"));
          const ids = [
            ...new Set(fields.flatMap((key) => key.split(":").slice(1))),
          ];
          if (
            ids.length &&
            (await tx.custom_field.count({
              where: {
                account_id: accountId,
                id: { in: ids },
                deleted_at: null,
                template: {
                  account_id: accountId,
                  deleted_at: null,
                  archived_at: null,
                },
              },
            })) !== ids.length
          )
            throw customFieldNotFound();
          if (!changes.canEditContactFields)
            fields = fields.concat(
              current.card_fields.filter((key) => key.startsWith("contact:")),
            );
        }
        const moves =
          changes.groupId !== undefined && changes.groupId !== current.group_id;
        const last = moves
          ? await tx.pipeline.aggregate({
              where: {
                deleted_at: null,
                account_id: accountId,
                group_id: changes.groupId,
              },
              _max: { position: true },
            })
          : null;
        const row = await tx.pipeline.update({
          where: { id_account_id: { id, account_id: accountId } },
          data: {
            ...(fields && { card_fields: fields }),
            ...(changes.name !== undefined ? { name: changes.name } : {}),
            ...(last
              ? {
                  group_id: changes.groupId,
                  position: (last._max.position ?? -1) + 1,
                }
              : {}),
          },
        });
        return this.toEntity(row);
      });
    } catch (error) {
      if (isPrismaCode(error, "P2002")) throw pipelineNameTaken();
      if (isPrismaCode(error, "P2003")) throw pipelineGroupNotFound();
      // Deleted between the read and the write.
      if (isPrismaCode(error, "P2025")) return null;
      throw mapPrismaError(error);
    }
  }

  async retirement(accountId: string, id: string) {
    return (await retirement(bulkClient(), accountId, id)).preview;
  }
  async delete(
    accountId: string,
    id: string,
    origin: ChangeOrigin,
    approval?: RetirePipelineDTO,
  ): Promise<boolean> {
    try {
      return await inTransaction(async (tx) => {
        // Held: no deal enters while its deals are told and deleted.
        const ids = approval?.destination ? [id, approval.destination] : [id];
        const held = await tx.$queryRaw<
          { id: string }[]
        >`SELECT id FROM pipeline WHERE id=ANY(${ids}::text[]) AND account_id=${accountId} AND deleted_at IS NULL ORDER BY id FOR UPDATE`;
        if (held.length !== ids.length) return false;
        const { rows, preview } = await retirement(tx, accountId, id, true);
        if (
          (approval || rows.length) &&
          approval?.revision !== preview.revision
        )
          throw new ConflictError("Review the deals again");
        const batch = inBatch(origin);
        if (approval?.destination)
          await transfer(tx, accountId, id, approval.destination, rows, batch);
        else await appendDealsRemoved(tx, accountId, { pipelineId: id }, batch);
        await tx.pipeline.update({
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
