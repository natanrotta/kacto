import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type {
  IDealsRepository,
  TimelineScope,
} from "@modules/pipeline/domain/repository/deals-repository.interface";
import { NotFoundError } from "@shared/error";
@injectable()
export class DealTimelineUseCase {
  constructor(
    @inject(DI_TOKENS.DealsRepository) private readonly deals: IDealsRepository,
  ) {}
  async execute(input: TimelineScope) {
    const linked = await this.deals.timeline(input);
    if (linked === null) throw new NotFoundError("Conversation unavailable");
    return { linked };
  }
}
