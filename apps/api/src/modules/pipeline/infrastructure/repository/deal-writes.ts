import {
  changeDealTag,
  dealTagIds,
} from "@modules/pipeline/domain/value-object/deal-tags";
import { MAX_DEAL_TAGS } from "@kacto/shared-types";
import { ConflictError } from "@shared/error";
import { lockAssignee } from "@core/database/active-member";
import { replaceCustomFields } from "@core/database/custom-field-tables";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import { writeDeal, dealClient } from "./deal-transaction";
import {
  Deal,
  lostReasonFor,
} from "@modules/pipeline/domain/entity/deal.entity";
import type {
  DealChange,
  CreateDealData,
  DealPlace,
  DealTagsChange,
  ImportedDeal,
  UpdateDealData,
} from "@modules/pipeline/domain/repository/deals-repository.interface";
import {
  isPositionTooLong,
  positionBetween,
  positionsBetween,
} from "@modules/pipeline/domain/value-object/deal-position";
import {
  dealContactNotFound,
  dealStatusStageMismatch,
  pipelineStageNotFound,
} from "@modules/pipeline/domain/value-object/pipeline-errors";
import {
  include,
  tagSelect,
  centsOf,
  centsField,
  assigneeColumns,
  toEntity,
} from "./deal-mapping";
import {
  lockPipeline,
  lockDealForMove,
  lockTargetStage,
  stagesOf,
  topOf,
  lockStage,
  gapAt,
  renumber,
} from "./deal-positions";

export async function create(
  accountId: string,
  data: CreateDealData,
): Promise<Deal | null> {
  try {
    const row = await writeDeal(async (tx) => {
      if (!(await lockPipeline(tx, accountId, data.pipelineId))) return null;
      const stages = await stagesOf(tx, accountId, data.pipelineId);
      const stage = stages.find(({ id }) => id === data.stageId);
      if (!stage) throw pipelineStageNotFound();
      if (stage.isExit) throw dealStatusStageMismatch();
      // The foreign key ignores `deleted_at` and its lock lets the contact
      // be deleted meanwhile, after the trigger `contact_deals` ran: FOR
      // SHARE makes that delete (or merge) wait and take this deal too.
      const live = await tx.$queryRaw<unknown[]>`
          SELECT 1 FROM contact
          WHERE id = ${data.contactId} AND account_id = ${accountId}
            AND deleted_at IS NULL
          FOR SHARE`;
      if (live.length === 0) throw dealContactNotFound();
      const close = data.close;
      const target = close ? Deal.exitOf(stages) : stage;
      const assignee = data.assignee ?? null;
      const isAvailable =
        assignee && (await lockAssignee(tx, accountId, assignee));
      const deal = await tx.deal.create({
        data: {
          account_id: accountId,
          pipeline_id: data.pipelineId,
          stage_id: target.id,
          contact_id: data.contactId,
          position: await topOf(tx, accountId, target.id),
          value_cents: centsField(data.valueCents) ?? null,
          ...(isAvailable && assigneeColumns(assignee)),
          ...(close && {
            status: close.status,
            reopen_stage_id: stage.id,
            lost_reason: lostReasonFor(close.status, close.lostReason),
            closed_at: new Date(),
          }),
          // `account_id` of each row comes from the deal's composite key.
          tags: { create: data.tagIds.map((tagId) => ({ tag_id: tagId })) },
        },
        include,
      });
      if (data.customFields)
        await replaceCustomFields(
          tx,
          { kind: "deal", accountId, id: deal.id },
          data.customFields,
        );
      return deal;
    });
    return row ? toEntity(row) : null;
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function importMany(
  accountId: string,
  pipelineId: string,
  stageId: string,
  contactIds: string[],
): Promise<ImportedDeal[] | null> {
  try {
    return await writeDeal(async (tx) => {
      if (!(await lockPipeline(tx, accountId, pipelineId))) return null;
      const stage = (await stagesOf(tx, accountId, pipelineId)).find(
        ({ id }) => id === stageId,
      );
      if (!stage) throw pipelineStageNotFound();
      if (stage.isExit) throw dealStatusStageMismatch();
      if (contactIds.length === 0) return [];
      // FOR SHARE, as in `create`, in id order: two imports of the same
      // contacts never wait on each other in a circle.
      const live = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM contact
          WHERE id = ANY(${contactIds}::text[]) AND account_id = ${accountId}
            AND deleted_at IS NULL
          ORDER BY id
          FOR SHARE`;
      const found = new Set(live.map(({ id }) => id));
      const picked = contactIds.filter((id) => found.has(id));
      if (picked.length === 0) return [];
      await lockStage(tx, accountId, stageId);
      const first = await tx.deal.findFirst({
        where: { account_id: accountId, stage_id: stageId },
        orderBy: { position: "asc" },
        select: { position: true },
      });
      const keys = positionsBetween(
        null,
        first?.position ?? null,
        picked.length,
      );
      const made = await tx.deal.createManyAndReturn({
        data: picked.map((contactId, i) => ({
          account_id: accountId,
          pipeline_id: pipelineId,
          stage_id: stageId,
          contact_id: contactId,
          position: keys[i] as string,
        })),
        select: { id: true, contact_id: true, position: true },
      });
      // The order given is the order of the keys.
      return made
        .sort((a, b) => (a.position < b.position ? -1 : 1))
        .map((row) => ({ id: row.id, contactId: row.contact_id }));
    });
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function changeStatus(
  accountId: string,
  id: string,
  change: { status: Deal["status"]; lostReason: string | null },
  now: Date,
): Promise<DealChange | null> {
  try {
    return await writeDeal(async (tx) => {
      if (!(await lockDealForMove(tx, accountId, id))) return null;
      const current = await tx.deal.findFirstOrThrow({
        where: { deleted_at: null, id, account_id: accountId },
        include,
      });
      const deal = toEntity(current);
      const stages = await stagesOf(tx, accountId, deal.pipelineId);
      const target = deal.statusTarget(change.status, stages);
      const position = target
        ? await topOf(tx, accountId, target.id)
        : deal.position;
      const { state } = deal.withStatus(
        change.status,
        change.lostReason,
        stages,
        position,
        now,
      );
      const row = await tx.deal.update({
        where: {
          deleted_at: null,
          id_account_id: { id, account_id: accountId },
        },
        data: {
          stage_id: state.stageId,
          status: state.status,
          position: state.position,
          stage_entered_at: state.stageEnteredAt,
          reopen_stage_id: state.reopenStageId,
          lost_reason: state.lostReason,
          closed_at: state.closedAt,
        },
      });
      // The write only changes the state. Tags and assignees came from the locked deal.
      return { before: deal, after: toEntity({ ...current, ...row }) };
    });
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function move(
  accountId: string,
  id: string,
  place: DealPlace,
  now: Date,
): Promise<DealChange | null> {
  try {
    return await writeDeal(async (tx) => {
      if (!(await lockDealForMove(tx, accountId, id))) return null;
      const current = await tx.deal.findFirstOrThrow({
        where: { deleted_at: null, id, account_id: accountId },
        include,
      });
      const deal = toEntity(current);
      const target = await lockTargetStage(
        tx,
        accountId,
        deal.pipelineId,
        place.stageId,
      );
      if (!target) throw pipelineStageNotFound();
      // Reject the move before changing any position.
      deal.moveTo(target, deal.position, now);
      const gap = await gapAt(tx, accountId, id, place);
      let position = positionBetween(gap.before, gap.after);
      if (isPositionTooLong(position)) {
        position = await renumber(tx, accountId, id, target.id, gap.before);
      }
      const { state } = deal.moveTo(target, position, now);
      const row = await tx.deal.update({
        where: {
          deleted_at: null,
          id_account_id: { id, account_id: accountId },
        },
        data: {
          stage_id: state.stageId,
          status: state.status,
          position: state.position,
          stage_entered_at: state.stageEnteredAt,
          reopen_stage_id: state.reopenStageId,
          lost_reason: state.lostReason,
          closed_at: state.closedAt,
        },
      });
      // The write only changes the state. Tags and assignees came from the locked deal.
      return { before: deal, after: toEntity({ ...current, ...row }) };
    });
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export async function update(
  accountId: string,
  id: string,
  data: UpdateDealData,
): Promise<{ deal: Deal; valueBefore: number | null } | null> {
  try {
    return await writeDeal(async (tx) => {
      const [before] = await tx.$queryRaw<{ value_cents: bigint | null }[]>`
          SELECT value_cents FROM deal
          WHERE deleted_at IS NULL AND id = ${id} AND account_id = ${accountId}
          FOR UPDATE`;
      if (!before) return null;
      const row = await tx.deal.update({
        where: {
          deleted_at: null,
          id_account_id: { id, account_id: accountId },
        },
        data: { value_cents: centsField(data.valueCents) },
        include,
      });
      return {
        deal: toEntity(row),
        valueBefore: centsOf(before.value_cents),
      };
    });
  } catch (error) {
    throw mapPrismaError(error);
  }
}

export function changeTag(
  accountId: string,
  id: string,
  tagId: string,
  action: "tag" | "untag",
): Promise<DealTagsChange | null> {
  return writeTags(accountId, id, (current) =>
    changeDealTag(current, tagId, action),
  );
}

export function setTags(
  accountId: string,
  id: string,
  tagIds: string[],
): Promise<DealTagsChange | null> {
  return writeTags(accountId, id, () => dealTagIds(tagIds));
}

/** The tags `next` gives for the ones the deal has, which is locked. */
async function writeTags(
  accountId: string,
  id: string,
  next: (current: string[]) => string[],
): Promise<DealTagsChange | null> {
  try {
    return await writeDeal(async (tx) => {
      const locked = await tx.$queryRaw<unknown[]>`
          SELECT 1 FROM deal WHERE deleted_at IS NULL AND id = ${id} AND account_id = ${accountId}
          FOR UPDATE`;
      if (!locked.length) return null;
      const where = {
        deleted_at: null,
        id_account_id: { id, account_id: accountId },
      };
      const before = (
        await tx.deal_tag.findMany({
          orderBy: { tag_id: "asc" },
          take: MAX_DEAL_TAGS + 1,
          ...tagSelect,
          where: { ...tagSelect.where, deal_id: id, account_id: accountId },
        })
      ).map(({ tag }) => tag);
      const tagIds = next(dealTagIds(before.map((tag) => tag.id)));
      const removed = before.filter((tag) => !tagIds.includes(tag.id));
      const addedIds = tagIds.filter(
        (tagId) => !before.some((tag) => tag.id === tagId),
      );
      const row = await tx.deal.update({
        where,
        data: {
          ...((removed.length > 0 || addedIds.length > 0) && {
            tags: {
              deleteMany: { tag_id: { in: removed.map((tag) => tag.id) } },
              create: addedIds.map((tagId) => ({ tag_id: tagId })),
            },
          }),
        },
        include: {
          ...include,
          tags: { where: tagSelect.where, include: tagSelect.select },
        },
      });
      const added = row.tags
        .map(({ tag }) => tag)
        .filter((tag) => addedIds.includes(tag.id));
      return { deal: toEntity(row), added, removed };
    });
  } catch (error) {
    if (error instanceof ConflictError) throw error;
    throw mapPrismaError(error);
  }
}

export async function deleteDeal(
  accountId: string,
  id: string,
): Promise<boolean> {
  try {
    const { count } = await dealClient().deal.updateMany({
      data: { deleted_at: new Date() },
      where: { id, account_id: accountId, deleted_at: null },
    });
    return count > 0;
  } catch (error) {
    throw mapPrismaError(error);
  }
}
