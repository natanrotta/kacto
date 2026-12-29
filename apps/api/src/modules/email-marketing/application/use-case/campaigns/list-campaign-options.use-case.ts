import { INFINITE_PAGE_SIZE } from "@pingo/shared-types";
import type { CampaignOptionsQuery } from "../../dto/campaign-options.dto";
import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { IEmailCampaignsRepository } from "../../../domain/repository/email-campaigns-repository.interface";
@injectable()
export class ListCampaignOptionsUseCase {
  constructor(
    @inject(DI_TOKENS.EmailCampaignsRepository)
    private readonly store: Pick<IEmailCampaignsRepository, "campaignOptions">,
  ) {}
  async execute(accountId: string, input: CampaignOptionsQuery) {
    const { ids, limit = INFINITE_PAGE_SIZE } = input;
    const rows = await this.store.campaignOptions(accountId, {
      ...input,
      limit,
    });
    const last = !ids && rows.length > limit ? rows[limit - 1] : undefined;
    return {
      items: rows
        .slice(0, ids?.length ?? limit)
        .map(({ id, name }) => ({ id, name })),
      nextCursor: last
        ? { at: last.created_at.toISOString(), id: last.id }
        : null,
    };
  }
}
