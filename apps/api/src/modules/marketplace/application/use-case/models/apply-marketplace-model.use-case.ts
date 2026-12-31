import { inject, injectable } from "tsyringe";
import type {
  ApplyMarketplaceModelRequestDTO,
  MarketplaceApplicationDTO,
} from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import { ModelContentsService } from "@modules/marketplace/application/service/model-contents.service";
import { usableModel } from "@modules/marketplace/application/service/usable-model";
import {
  contentsOf,
  creatableBy,
  isEmpty,
  type MarketplaceSeat,
} from "@modules/marketplace/domain/value-object/marketplace-model";
import type { IMarketplaceApplicationsRepository } from "@modules/marketplace/domain/repository/marketplace-applications-repository.interface";
import { BadRequestError, ErrorCodes } from "@shared/error";
import type { ILoggerProvider } from "@shared/provider/logger-provider.interface";

export interface ApplyMarketplaceModelInput extends ApplyMarketplaceModelRequestDTO {
  accountId: string;
  /** Null when an agent asked for it. */
  userId: string | null;
  seat: MarketplaceSeat;
  key: string;
}

@injectable()
export class ApplyMarketplaceModelUseCase {
  constructor(
    @inject(DI_TOKENS.MarketplaceApplicationsRepository)
    private readonly applications: IMarketplaceApplicationsRepository,
    @inject(ModelContentsService)
    private readonly contents: ModelContentsService,
    @inject(DI_TOKENS.LoggerProvider) private readonly logger: ILoggerProvider,
  ) {}

  async execute({
    accountId,
    userId,
    seat,
    key,
    requestId,
    skip,
    names,
    groupId,
    autoLink,
    reach,
  }: ApplyMarketplaceModelInput): Promise<MarketplaceApplicationDTO> {
    const model = usableModel(key, seat);
    const contents = creatableBy(seat, contentsOf(model, skip));
    if (isEmpty(contents))
      throw new BadRequestError(
        "Nothing to apply",
        undefined,
        ErrorCodes.MARKETPLACE_NOTHING_TO_APPLY,
      );
    const application = await this.applications.applyOnce(
      { accountId, userId, modelKey: key, requestId },
      (previous) =>
        this.contents.apply(
          { accountId, userId },
          { ...contents, previous },
          {
            names,
            groupId,
            autoLink,
            reach,
          },
        ),
    );
    this.logger.info({ accountId, modelKey: key }, "Marketplace model applied");
    return application.toJSON();
  }
}
