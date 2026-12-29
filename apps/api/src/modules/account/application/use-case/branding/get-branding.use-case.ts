import { inject, injectable } from "tsyringe";
import { DEFAULT_BRANDING, type AccountBrandingDTO } from "@pingo/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { IBrandingRepository } from "@modules/account/domain/repository/branding-repository.interface";

@injectable()
export class GetBrandingUseCase {
  constructor(
    @inject(DI_TOKENS.BrandingRepository)
    private readonly branding: IBrandingRepository,
  ) {}

  async execute(accountId: string): Promise<AccountBrandingDTO> {
    return (await this.branding.find(accountId)) ?? DEFAULT_BRANDING;
  }
}
