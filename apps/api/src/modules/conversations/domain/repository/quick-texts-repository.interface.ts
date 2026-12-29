import type { QuickTextDTO, QuickTextInputDTO } from "@kacto/shared-types";
import type { CreatedWindow } from "@shared/util/created-page";

export interface IQuickTextsRepository {
  list(
    accountId: string,
    search: string,
    window: CreatedWindow,
  ): Promise<QuickTextDTO[]>;
  save(
    accountId: string,
    input: QuickTextInputDTO,
    id?: string,
  ): Promise<QuickTextDTO>;
  remove(accountId: string, id: string): Promise<void>;
}
