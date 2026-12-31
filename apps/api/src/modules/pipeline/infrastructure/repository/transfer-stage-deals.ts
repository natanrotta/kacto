import {
  appendAccountEvents,
  assigneeTargetOf,
} from "@core/database/append-account-event";
import type { Prisma } from "@generated/prisma/client";
import {
  type ChangeOrigin,
  inBatch,
} from "@modules/activity/domain/value-object/actor";
import type { PipelineStage } from "@modules/pipeline/domain/entity/pipeline-stage.entity";
import { positionsBetween } from "@modules/pipeline/domain/value-object/deal-position";
import type { StagesPlan } from "@modules/pipeline/domain/value-object/stages-plan";
import { InternalError } from "@shared/error";

/** The caller holds the pipeline lock until the stages and every event commit.
 * Each write removes a page from the source; using offsets would skip deals. */
export async function transferStageDeals(
  tx: Prisma.TransactionClient,
  accountId: string,
  pipelineId: string,
  current: PipelineStage[],
  plan: StagesPlan,
  origin: ChangeOrigin,
) {
  const size = 500;
  const batch = inBatch(origin);
  const nameOf = new Map(current.map(({ id, name }) => [id, name]));
  const last = await tx.deal.findFirst({
    where: { account_id: accountId, stage_id: plan.entryId },
    orderBy: { position: "desc" },
    select: { position: true },
  });
  let tail = last?.position ?? null;
  for (;;) {
    const moving = await tx.deal.findMany({
      where: {
        account_id: accountId,
        pipeline_id: pipelineId,
        stage_id: { in: plan.removed },
      },
      orderBy: [
        { stage: { position: "asc" } },
        { position: "asc" },
        { id: "asc" },
      ],
      take: size,
      select: {
        id: true,
        stage_id: true,
        contact_id: true,
        assignee_user_id: true,
        assignee_agent_id: true,
      },
    });
    if (!moving.length) return;
    const keys = positionsBetween(tail, null, moving.length);
    const changed = await tx.$queryRaw<
      { id: string; deleted_at: Date | null }[]
    >`
              UPDATE deal SET
                stage_id = ${plan.entryId},
                position = moved.position,
                stage_entered_at = now(),
                updated_at = now()
              FROM unnest(${moving.map((deal) => deal.id)}::text[], ${keys}::text[])
                AS moved(id, position)
              WHERE deal.id = moved.id AND deal.account_id = ${accountId} AND deal.pipeline_id=${pipelineId}
              RETURNING deal.id,deal.deleted_at`;
    const active = new Set(
      changed.filter((row) => !row.deleted_at).map((row) => row.id),
    );
    if (changed.length !== moving.length)
      throw new InternalError("Stage transfer lost a deal");
    tail = keys.at(-1)!;
    await appendAccountEvents(
      tx,
      moving
        .filter((deal) => active.has(deal.id))
        .map((deal) => ({
          accountId,
          type: "deal.stage_moved",
          dealId: deal.id,
          pipelineId,
          contactId: deal.contact_id,
          assignee: assigneeTargetOf(deal),
          origin: batch,
          payload: {
            fromStageId: deal.stage_id,
            fromStageName: nameOf.get(deal.stage_id) ?? "",
            toStageId: plan.entryId,
            toStageName: nameOf.get(plan.entryId) ?? "",
          },
        })),
    );

    if (moving.length < size) return;
  }
}
