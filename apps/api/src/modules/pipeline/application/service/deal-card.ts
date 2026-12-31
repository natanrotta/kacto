import type { DealCardDTO } from "@kacto/shared-types";
import type { DealCard } from "@modules/pipeline/domain/repository/deals-repository.interface";

export const dealCardDTO = (card: DealCard): DealCardDTO => ({
  id: card.id,
  pipelineId: card.pipelineId,
  stageId: card.stageId,
  status: card.status,
  stageEnteredAt: card.stageEnteredAt.toISOString(),
  lostReason: card.lostReason,
  closedAt: card.closedAt?.toISOString() ?? null,
  valueCents: card.valueCents,
  contact: card.contact,
  ...(card.cardValues && { cardValues: card.cardValues }),
  contactTags: card.contactTags,
  dealTags: card.dealTags,
  assignee: card.assignee,
  createdAt: card.createdAt.toISOString(),
});
