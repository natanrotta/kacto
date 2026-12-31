import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { QuickTextInputDTO } from "@kacto/shared-types";
import type { PickerPageQuery } from "@shared/dto/common.dto";
import { createdPage } from "@shared/util/created-page";
import type { IQuickTextsRepository } from "@modules/conversations/domain/repository/quick-texts-repository.interface";

@injectable()
export class QuickTextsUseCase {
  constructor(
    @inject(DI_TOKENS.QuickTextsRepository)
    private readonly texts: IQuickTextsRepository,
  ) {}
  async list(accountId: string, query: PickerPageQuery) {
    const page = createdPage("quick-texts", accountId, query);
    const rows = await this.texts.list(
      accountId,
      query.search ?? "",
      page.window,
    );
    return page.result(
      rows.slice(0, page.limit),
      rows.length > page.limit,
      (row) => row.updatedAt,
    );
  }
  save(accountId: string, input: QuickTextInputDTO, id?: string) {
    return this.texts.save(accountId, input, id);
  }
  remove(accountId: string, id: string) {
    return this.texts.remove(accountId, id);
  }
}
