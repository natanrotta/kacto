import { inject, injectable } from "tsyringe";
import type { AccountBrandingDTO } from "@pingo/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { IBrandingRepository } from "@modules/account/domain/repository/branding-repository.interface";

@injectable()
export class SaveBrandingUseCase {
  constructor(
    @inject(DI_TOKENS.BrandingRepository)
    private readonly branding: IBrandingRepository,
  ) {}

  async execute(
    accountId: string,
    input: AccountBrandingDTO,
  ): Promise<AccountBrandingDTO> {
    await this.branding.save(accountId, input);
    return input;
  }
}
