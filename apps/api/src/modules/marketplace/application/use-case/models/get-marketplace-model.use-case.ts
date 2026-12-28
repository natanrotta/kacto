import { inject, injectable } from "tsyringe";
import type { MarketplaceModelDetailDTO } from "@pingo/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { IMarketplaceApplicationsRepository } from "@modules/marketplace/domain/repository/marketplace-applications-repository.interface";
import { ModelContentsService } from "@modules/marketplace/application/service/model-contents.service";
import { usableModel } from "@modules/marketplace/application/service/usable-model";
import {
  blockedFor,
  canCreatePart,
  contentsOf,
  creatableBy,
  describeModel,
  type MarketplaceSeat,
} from "@modules/marketplace/domain/value-object/marketplace-model";

/** A model, and what applying it to this account would do now. */
@injectable()
export class GetMarketplaceModelUseCase {
  constructor(
    @inject(ModelContentsService)
    private readonly contents: ModelContentsService,
    @inject(DI_TOKENS.MarketplaceApplicationsRepository)
    private readonly applications: IMarketplaceApplicationsRepository,
  ) {}

  async execute(
    accountId: string,
    seat: MarketplaceSeat,
    key: string,
    { includeInstallation = false } = {},
  ): Promise<MarketplaceModelDetailDTO> {
    const model = usableModel(key, seat);
    const contents = contentsOf(model);
    const previous = await this.applications.latest(accountId, key, true);
    const last = previous?.toJSON();
    const { parts, fieldRoom, agentRoom } = await this.contents.plan(
      accountId,
      {
        ...creatableBy(seat, contents),
        previous: last?.parts,
      },
    );
    return {
      model: describeModel(model),
      parts: [...parts, ...blockedFor(seat, contents)],
      ...(includeInstallation &&
        previous?.active &&
        last && {
          lastInstallation: {
            appliedAt: last.appliedAt,
            items: last.parts
              .filter(({ type }) => canCreatePart(type, seat))
              .map(({ id, type, label, isNew }) => ({
                id,
                type,
                label,
                isNew,
              })),
          },
        }),
      fieldRoom,
      agentRoom,
    };
  }
}
