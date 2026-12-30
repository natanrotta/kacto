import { cursorScope, scopedCursor } from "@shared/util/page-cursor";
import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { DealPageDTO } from "@kacto/shared-types";
import type { ListDealsDTO } from "@modules/pipeline/application/dto/deal.dto";
import { dealCardDTO } from "@modules/pipeline/application/service/deal-card";
import type { IDealsRepository } from "@modules/pipeline/domain/repository/deals-repository.interface";
import type { IPipelineStagesRepository } from "@modules/pipeline/domain/repository/pipeline-stages-repository.interface";
import {
  decodeDealCursor,
  encodeDealCursor,
} from "@modules/pipeline/domain/value-object/deal-cursor";
import {
  pipelineNotFound,
  pipelineStageNotFound,
} from "@modules/pipeline/domain/value-object/pipeline-errors";

export interface ListDealsInput extends ListDealsDTO {
  accountId: string;
  allowLegacyCursor?: boolean;
  canReadContacts?: boolean;
  pipelineId: string;
}

/** One page of one column, with the board's filter and order. */
@injectable()
export class ListDealsUseCase {
  constructor(
    @inject(DI_TOKENS.PipelineStagesRepository)
    private readonly stages: IPipelineStagesRepository,
    @inject(DI_TOKENS.DealsRepository)
    private readonly deals: IDealsRepository,
  ) {}

  async execute({
    accountId,
    pipelineId,
    stageId,
    sort,
    cursor,
    allowLegacyCursor,
    canReadContacts,
    limit,
    ...filter
  }: ListDealsInput): Promise<DealPageDTO> {
    const position = scopedCursor(
      cursorScope("deals", accountId, pipelineId, stageId, sort, filter),
      allowLegacyCursor,
    );
    const after = cursor
      ? decodeDealCursor(position.decode(cursor), sort)
      : undefined;
    const presence = await this.stages.stagePresence(
      accountId,
      pipelineId,
      stageId,
    );
    if (!presence.pipeline) throw pipelineNotFound();
    if (!presence.stage) throw pipelineStageNotFound();
    const page = await this.deals.listColumn(accountId, {
      pipelineId,
      stageId,
      cardFields: presence.cardFields?.filter(
        (key) =>
          key.startsWith("deal:") ||
          (canReadContacts && key.startsWith("contact:")),
      ),
      filter: { ...filter, search: filter.search || undefined },
      sort,
      after,
      limit,
    });
    return {
      deals: page.cards.map(dealCardDTO),
      nextCursor: page.next
        ? position.encode(encodeDealCursor(page.next))
        : null,
    };
  }
}
