import { createdPage, type PageQuery } from "@shared/util/created-page";
import { inject, injectable } from "tsyringe";
import type { CursorPage, ApiTokenDTO } from "@pingo/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { IApiTokenRepository } from "@modules/account/domain/repository/api-token-repository.interface";

/** The active tokens of the account, without their secrets. */
@injectable()
export class ListApiTokensUseCase {
  constructor(
    @inject(DI_TOKENS.ApiTokenRepository)
    private readonly apiTokenRepository: IApiTokenRepository,
  ) {}

  async execute(
    accountId: string,
    query: PageQuery = {},
  ): Promise<CursorPage<ApiTokenDTO>> {
    const page = createdPage("api-tokens", accountId, query);
    const tokens = await this.apiTokenRepository.list(accountId, page.window);
    return page.result(
      tokens.slice(0, page.limit).map((token) => token.toJSON()),
      tokens.length > page.limit,
    );
  }
}
