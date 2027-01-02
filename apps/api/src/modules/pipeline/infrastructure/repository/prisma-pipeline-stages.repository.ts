import { injectable } from "tsyringe";
import { MAX_STAGES_PER_PIPELINE } from "@kacto/shared-types";
import { transferStageDeals } from "./transfer-stage-deals";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { dealClient } from "./deal-transaction";
import { inTransaction } from "@core/database/transaction";
import type { pipeline_stage as PrismaPipelineStage } from "@generated/prisma/client";
import type { ChangeOrigin } from "@modules/activity/domain/value-object/actor";
import { PipelineStage } from "@modules/pipeline/domain/entity/pipeline-stage.entity";
import type { IPipelineStagesRepository } from "@modules/pipeline/domain/repository/pipeline-stages-repository.interface";
import {
  planStages,
  type WantedStage,
} from "@modules/pipeline/domain/value-object/stages-plan";

export const pipelineStageToEntity = (
  row: PrismaPipelineStage,
): PipelineStage =>
  new PipelineStage({
    id: row.id,
    accountId: row.account_id,
    pipelineId: row.pipeline_id,
    name: row.name,
    color: row.color,
    kind: row.kind,
    position: row.position,
  });

@injectable()
export class PrismaPipelineStagesRepository implements IPipelineStagesRepository {
  async stagePresence(accountId: string, pipelineId: string, stageId: string) {
    const [row] = await dealClient().$queryRaw<
      { pipeline: boolean; stage: boolean; cardFields: string[] }[]
    >`
 SELECT true AS pipeline, card_fields AS "cardFields",
        EXISTS (SELECT 1 FROM pipeline_stage WHERE deleted_at IS NULL AND account_id=${accountId} AND pipeline_id=${pipelineId} AND id=${stageId}) AS stage
 FROM pipeline WHERE deleted_at IS NULL AND id=${pipelineId} AND account_id=${accountId}
 `.catch((error: unknown) => {
      throw mapPrismaError(error);
    });
    return row ?? { pipeline: false, stage: false, cardFields: [] };
  }
  async listByPipeline(
    accountId: string,
    pipelineId: string,
  ): Promise<PipelineStage[]> {
    return this.listByPipelines(accountId, [pipelineId]);
  }

  async listByPipelines(
    accountId: string,
    pipelineIds: string[],
  ): Promise<PipelineStage[]> {
    try {
      const rows = await dealClient().pipeline_stage.findMany({
        where: {
          deleted_at: null,
          pipeline: { deleted_at: null },
          account_id: accountId,
          pipeline_id: { in: pipelineIds },
        },
        take: MAX_STAGES_PER_PIPELINE * pipelineIds.length,
        orderBy: { position: "asc" },
      });
      return rows.map(pipelineStageToEntity);
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async countDeals(
    accountId: string,
    pipelineId: string | string[],
  ): Promise<Map<string, number>> {
    try {
      const rows = await dealClient().deal.groupBy({
        by: ["stage_id"],
        where: {
          deleted_at: null,
          account_id: accountId,
          pipeline_id: Array.isArray(pipelineId)
            ? { in: pipelineId }
            : pipelineId,
        },
        _count: { _all: true },
      });
      return new Map(rows.map((row) => [row.stage_id, row._count._all]));
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async save(
    accountId: string,
    pipelineId: string,
    wanted: WantedStage[],
    origin: ChangeOrigin,
  ): Promise<PipelineStage[] | null> {
    try {
      return await inTransaction(async (tx) => {
        const locked = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM pipeline
          WHERE deleted_at IS NULL AND id = ${pipelineId} AND account_id = ${accountId}
          FOR UPDATE`;
        if (locked.length === 0) return null;
        const current = (
          await tx.pipeline_stage.findMany({
            where: {
              deleted_at: null,
              account_id: accountId,
              pipeline_id: pipelineId,
            },
            take: MAX_STAGES_PER_PIPELINE,
          })
        ).map(pipelineStageToEntity);
        const plan = planStages(current, wanted);

        if (plan.removed.length > 0) {
          await transferStageDeals(
            tx,
            accountId,
            pipelineId,
            current,
            plan,
            origin,
          );
          // Reserve negative positions for retired stages. The deferred
          // unique key still protects every live reordering.
          await tx.$executeRaw`
            WITH retired AS (
              SELECT id, row_number() OVER (ORDER BY id) ordinal FROM pipeline_stage
              WHERE account_id=${accountId} AND pipeline_id=${pipelineId}
                AND id=ANY(${plan.removed}::text[]) AND kind='CUSTOM' AND deleted_at IS NULL
            ), previous AS (
              SELECT LEAST(0,min(position)) first FROM pipeline_stage
              WHERE account_id=${accountId} AND pipeline_id=${pipelineId}
            )
            UPDATE pipeline_stage s SET position=previous.first-retired.ordinal,
              deleted_at=now(),updated_at=now()
            FROM previous,retired WHERE s.id=retired.id`;
          await tx.deal.updateMany({
            where: {
              account_id: accountId,
              pipeline_id: pipelineId,
              reopen_stage_id: { in: plan.removed },
            },
            data: { reopen_stage_id: null },
          });
          await tx.pipeline_webhook.updateMany({
            where: {
              account_id: accountId,
              pipeline_id: pipelineId,
              stage_id: { in: plan.removed },
            },
            data: { stage_id: null, is_active: false },
          });
        }
        if (plan.kept.length) {
          await tx.$executeRaw`
            UPDATE pipeline_stage s
            SET name=v.name, color=v.color::tag_color, position=v.position, updated_at=now()
            FROM unnest(
              ${plan.kept.map((s) => s.id)}::text[],
              ${plan.kept.map((s) => s.name)}::text[],
              ${plan.kept.map((s) => s.color)}::text[],
              ${plan.kept.map((s) => s.position)}::int[]
            ) AS v(id,name,color,position)
            WHERE s.id=v.id AND s.account_id=${accountId} AND s.pipeline_id=${pipelineId}`;
        }
        if (plan.created.length > 0) {
          await tx.pipeline_stage.createMany({
            data: plan.created.map((stage) => ({
              ...stage,
              kind: "CUSTOM" as const,
              account_id: accountId,
              pipeline_id: pipelineId,
            })),
          });
        }
        await tx.pipeline_stage.update({
          where: { id: plan.exit.id },
          data: { position: plan.exit.position },
        });
        const rows = await tx.pipeline_stage.findMany({
          where: {
            deleted_at: null,
            account_id: accountId,
            pipeline_id: pipelineId,
          },
          take: MAX_STAGES_PER_PIPELINE,
          orderBy: { position: "asc" },
        });
        return rows.map(pipelineStageToEntity);
      });
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
}
