import { MAX_STAGES_PER_PIPELINE } from "@kacto/shared-types";
import { Prisma, type pipeline_stage } from "@generated/prisma/client";
import type { PipelineStage } from "@modules/pipeline/domain/entity/pipeline-stage.entity";
import type { DealPlace } from "@modules/pipeline/domain/repository/deals-repository.interface";
import { positionBetween } from "@modules/pipeline/domain/value-object/deal-position";
import { pipelineStageToEntity } from "./prisma-pipeline-stages.repository";

/** The pipeline, locked FOR SHARE: a stage save (FOR UPDATE) waits for this
 *  write, and this write for it. False when it is not the account's. */
export async function lockPipeline(
  tx: Prisma.TransactionClient,
  accountId: string,
  pipelineId: string,
): Promise<boolean> {
  const rows = await tx.$queryRaw<unknown[]>`
    SELECT 1 FROM pipeline
    WHERE deleted_at IS NULL AND id = ${pipelineId} AND account_id = ${accountId}
    FOR SHARE`;
  return rows.length > 0;
}

export async function stagesOf(
  tx: Prisma.TransactionClient,
  accountId: string,
  pipelineId: string,
): Promise<PipelineStage[]> {
  const rows = await tx.pipeline_stage.findMany({
    take: MAX_STAGES_PER_PIPELINE,
    where: { deleted_at: null, account_id: accountId, pipeline_id: pipelineId },
    orderBy: { position: "asc" },
  });
  return rows.map(pipelineStageToEntity);
}

/** A key before the stage's first deal. The stage row is locked FOR UPDATE
 *  first: two deals going to its top at once take turns, never one key. */
export async function topOf(
  tx: Prisma.TransactionClient,
  accountId: string,
  stageId: string,
): Promise<string> {
  await lockStage(tx, accountId, stageId);
  const first = await tx.deal.findFirst({
    where: { account_id: accountId, stage_id: stageId },
    orderBy: { position: "asc" },
    select: { position: true },
  });
  return positionBetween(null, first?.position ?? null);
}

/** The stage row, locked FOR UPDATE: two deals placed in it take turns. */
export async function lockStage(
  tx: Prisma.TransactionClient,
  accountId: string,
  stageId: string,
): Promise<void> {
  await tx.$queryRaw`
    SELECT 1 FROM pipeline_stage
    WHERE id = ${stageId} AND account_id = ${accountId}
    FOR UPDATE`;
}

/** The keys around the place a card was dropped, as the column is now (the
 *  card itself left out): after `beforeId`, else before `afterId`, else (an
 *  anchor gone from the stage) at the top. */
export async function gapAt(
  tx: Prisma.TransactionClient,
  accountId: string,
  id: string,
  place: DealPlace,
): Promise<{ before: string | null; after: string | null }> {
  // PostgreSQL compares positions in the column's C collation. Prefer the
  // left anchor. If both disappeared, the first remaining deal follows us.
  const beforeId = place.beforeId ?? null;
  const afterId = place.afterId ?? null;
  const [gap] = await tx.$queryRaw<
    { before: string | null; after: string | null }[]
  >`
    WITH remaining AS NOT MATERIALIZED (
      SELECT id, position FROM deal
      WHERE account_id=${accountId} AND stage_id=${place.stageId} AND id<>${id}
    ), anchor AS (
      SELECT position, id=${beforeId} AS on_left
      FROM remaining WHERE id IN (${beforeId},${afterId})
      ORDER BY CASE WHEN id=${beforeId} THEN 0 ELSE 1 END LIMIT 1
    )
    SELECT CASE WHEN on_left THEN a.position
                ELSE (SELECT position FROM remaining WHERE position<a.position ORDER BY position DESC LIMIT 1)
           END AS "before",
           CASE WHEN a.position IS NULL THEN (SELECT position FROM remaining ORDER BY position LIMIT 1)
                WHEN on_left THEN (SELECT position FROM remaining WHERE position>a.position ORDER BY position LIMIT 1)
                ELSE a.position
           END AS "after"
    FROM (VALUES (1)) AS seed(n) LEFT JOIN anchor a ON true`;
  return gap!;
}

/** Acquire the parent before the deal, also when a stage save is in flight.
 * Snapshot related data separately, after a blocked lock has returned. */
export async function lockDealForMove(
  tx: Prisma.TransactionClient,
  accountId: string,
  id: string,
) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    WITH parent AS MATERIALIZED (
      SELECT p.id FROM pipeline p JOIN deal d ON d.pipeline_id=p.id AND d.account_id=p.account_id
      WHERE p.deleted_at IS NULL AND d.deleted_at IS NULL AND d.id=${id} AND d.account_id=${accountId} FOR SHARE OF p
    )
    SELECT d.id FROM deal d JOIN parent p ON p.id=d.pipeline_id
    WHERE d.deleted_at IS NULL AND d.id=${id} AND d.account_id=${accountId} FOR UPDATE OF d`;
  return rows.length > 0;
}

export async function lockTargetStage(
  tx: Prisma.TransactionClient,
  accountId: string,
  pipelineId: string,
  stageId: string,
) {
  const [row] = await tx.$queryRaw<pipeline_stage[]>`
    SELECT id,account_id,pipeline_id,name,color,kind,position,created_at,updated_at
    FROM pipeline_stage WHERE deleted_at IS NULL AND account_id=${accountId} AND pipeline_id=${pipelineId}
      AND id=${stageId} FOR UPDATE`;
  return row ? pipelineStageToEntity(row) : null;
}

/**
 * Fresh, short keys for the whole stage, the moved deal at the gap: its key
 * comes back for it to be saved with. The stage's other deals are locked
 * (in key order, past the usual pipeline → deal → stage order: a rare cycle
 * with another renumber fails the move, and the board reads it again); one
 * that left meanwhile is not rewritten. The unique index on `(stage_id,
 * position)` is checked row by row, so every key first goes out of the way
 * (`~` sorts after every digit and is never a key); the moved deal keeps its
 * temporary key until the caller saves it.
 */
export async function renumber(
  tx: Prisma.TransactionClient,
  accountId: string,
  id: string,
  stageId: string,
  gapBefore: string | null,
): Promise<string> {
  // The caller holds the stage lock. Temporary keys sort after every real
  // position. A processed row therefore cannot enter the next batch.
  const batchSize = 500;
  let last: string | null = null;
  let moved: string | undefined;
  const next = (): string => (last = positionBetween(last, null));
  await tx.$executeRaw`
    UPDATE deal SET position='~~'||id
    WHERE account_id=${accountId} AND id=${id}`;
  if (gapBefore === null) moved = next();
  for (;;) {
    const rows = await tx.$queryRaw<{ id: string; position: string }[]>`
      SELECT id,position FROM deal
      WHERE account_id=${accountId} AND stage_id=${stageId}
        AND position < '~' AND id<>${id}
      ORDER BY position,id LIMIT ${batchSize}
      FOR UPDATE`;
    if (!rows.length) break;
    const keys = rows.map((row) => {
      if (moved === undefined && gapBefore !== null && row.position > gapBefore)
        moved = next();
      return next();
    });
    await tx.$executeRaw`
      UPDATE deal SET position='~'||v.key
      FROM unnest(${rows.map((r) => r.id)}::text[],${keys}::text[]) AS v(id,key)
      WHERE deal.id=v.id AND deal.account_id=${accountId}
        AND deal.stage_id=${stageId}`;
    if (rows.length < batchSize) break;
  }
  await tx.$executeRaw`
    UPDATE deal SET position=substring(position FROM 2)
    WHERE account_id=${accountId} AND stage_id=${stageId}
      AND id<>${id} AND position>='~'`;
  return moved ?? next();
}
