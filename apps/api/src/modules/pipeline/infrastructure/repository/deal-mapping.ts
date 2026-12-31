import type { AssigneeDTO, AvatarRef } from "@kacto/shared-types";
import { Prisma } from "@generated/prisma/client";
import type { AssigneeTarget } from "@modules/activity/domain/value-object/actor";
import { Deal } from "@modules/pipeline/domain/entity/deal.entity";
import type { DealCard } from "@modules/pipeline/domain/repository/deals-repository.interface";
import { userAssignee } from "./user-assignee";

// The assignee by its own foreign keys. An agent is only soft-deleted, so a
// deleted one still has its name.
export const include = {
  tags: { where: { tag: { deleted_at: null } }, select: { tag_id: true } },
  assignee_user: { select: { id: true, name: true, avatar_ref: true } },
  assignee_agent: { select: { id: true, name: true, color: true } },
} as const;

type DealRow = Prisma.dealGetPayload<{ include: typeof include }>;

export const tagSelect = {
  where: { tag: { deleted_at: null } },
  select: { tag: { select: { id: true, label: true, color: true } } },
} as const;

export const cardInclude = {
  contact: {
    select: {
      id: true,
      name: true,
      email: true,
      phone: { select: { e164: true } },
      avatar_ref: true,
      tags: tagSelect,
    },
  },
  tags: tagSelect,
  assignee_user: include.assignee_user,
  assignee_agent: include.assignee_agent,
} as const;

type CardRow = Prisma.dealGetPayload<{ include: typeof cardInclude }>;

export const assigneeOf = (
  row: Pick<DealRow, "assignee_user" | "assignee_agent">,
): AssigneeDTO | null =>
  row.assignee_agent
    ? { type: "agent", ...row.assignee_agent }
    : row.assignee_user
      ? userAssignee(row.assignee_user)
      : null;

export const isAssignedTo = (row: DealRow, target: AssigneeTarget): boolean =>
  target === null
    ? row.assignee_user_id === null && row.assignee_agent_id === null
    : target.type === "user"
      ? row.assignee_user_id === target.userId
      : row.assignee_agent_id === target.agentId;

/** A BIGINT of cents: at most `MAX_DEAL_VALUE_CENTS` (CHECK), well inside a
 *  safe integer. */
export const centsOf = (value: bigint | null): number | null =>
  value === null ? null : Number(value);

/** Absent stays as it is, null clears it. */
export const centsField = (
  value: number | null | undefined,
): bigint | null | undefined =>
  value === undefined || value === null ? value : BigInt(value);

const byLabel = (a: { label: string }, b: { label: string }): number =>
  a.label.localeCompare(b.label);

export const assigneeColumns = (target: AssigneeTarget) => ({
  assignee_user_id: target?.type === "user" ? target.userId : null,
  assignee_agent_id: target?.type === "agent" ? target.agentId : null,
});

export function toEntity(
  row: Omit<DealRow, "tags"> & { tags: { tag_id: string }[] },
): Deal {
  return new Deal({
    id: row.id,
    accountId: row.account_id,
    pipelineId: row.pipeline_id,
    stageId: row.stage_id,
    contactId: row.contact_id,
    status: row.status,
    position: row.position,
    stageEnteredAt: row.stage_entered_at,
    reopenStageId: row.reopen_stage_id,
    lostReason: row.lost_reason,
    closedAt: row.closed_at,
    valueCents: centsOf(row.value_cents),
    tagIds: row.tags.map((tag) => tag.tag_id),
    assignee: assigneeOf(row),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  });
}

export function toCard(row: CardRow): DealCard {
  return {
    id: row.id,
    pipelineId: row.pipeline_id,
    stageId: row.stage_id,
    status: row.status,
    stageEnteredAt: row.stage_entered_at,
    lostReason: row.lost_reason,
    closedAt: row.closed_at,
    valueCents: centsOf(row.value_cents),
    createdAt: row.created_at,
    contact: {
      id: row.contact.id,
      name: row.contact.name,
      email: row.contact.email,
      phone: row.contact.phone?.e164 ?? null,
      // The CHECK keeps it in the range.
      avatarRef: row.contact.avatar_ref as AvatarRef,
    },
    contactTags: row.contact.tags.map(({ tag }) => tag).sort(byLabel),
    dealTags: row.tags.map(({ tag }) => tag).sort(byLabel),
    assignee: assigneeOf(row),
  };
}
