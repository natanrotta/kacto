import { inject, injectable } from "tsyringe";
import type {
  ApplyMarketplaceModelRequestDTO,
  MarketplaceApplicationDTO,
} from "@pingo/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import {
  TagPackService,
  tagPartKey,
} from "@modules/marketplace/application/service/tag-pack.service";
import {
  type MarketplaceSeat,
  usableModel,
} from "@modules/marketplace/application/service/usable-model";
import type { IMarketplaceApplicationsRepository } from "@modules/marketplace/domain/repository/marketplace-applications-repository.interface";
import { BadRequestError, ErrorCodes } from "@shared/error";
import type { ILoggerProvider } from "@shared/provider/logger-provider.interface";

export interface ApplyMarketplaceModelInput extends ApplyMarketplaceModelRequestDTO {
  accountId: string;
  userId: string;
  seat: MarketplaceSeat;
  key: string;
}

@injectable()
export class ApplyMarketplaceModelUseCase {
  constructor(
    @inject(DI_TOKENS.MarketplaceApplicationsRepository)
    private readonly applications: IMarketplaceApplicationsRepository,
    @inject(TagPackService) private readonly tagPacks: TagPackService,
    @inject(DI_TOKENS.LoggerProvider) private readonly logger: ILoggerProvider,
  ) {}

  async execute({
    accountId,
    userId,
    seat,
    key,
    requestId,
    skip = [],
  }: ApplyMarketplaceModelInput): Promise<MarketplaceApplicationDTO> {
    const model = usableModel(key, seat);
    const left = new Set(skip);
    const tags = model.tags.filter(({ label }) => !left.has(tagPartKey(label)));
    if (tags.length === 0)
      throw new BadRequestError(
        "Nothing to apply",
        undefined,
        ErrorCodes.MARKETPLACE_NOTHING_TO_APPLY,
      );
    const application = await this.applications.applyOnce(
      { accountId, userId, modelKey: key, requestId },
      () => this.tagPacks.apply(accountId, tags),
    );
    this.logger.info({ accountId, modelKey: key }, "Marketplace model applied");
    return application.toJSON();
  }
}
