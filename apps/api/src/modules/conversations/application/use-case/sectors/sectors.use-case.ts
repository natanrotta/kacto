import { inject, injectable } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import type { SectorInputDTO } from "@kacto/shared-types";
import type { PickerPageQuery } from "@shared/dto/common.dto";
import { createdPage } from "@shared/util/created-page";
import type { ISectorsRepository } from "@modules/conversations/domain/repository/sectors-repository.interface";

@injectable()
export class SectorsUseCase {
  constructor(
    @inject(DI_TOKENS.SectorsRepository)
    private readonly sectors: ISectorsRepository,
  ) {}
  async list(
    accountId: string,
    query: PickerPageQuery & {
      id?: string | undefined;
      membershipId?: string | undefined;
    },
    withMembers = false,
  ) {
    const membershipId = withMembers ? query.membershipId : undefined;
    const page = createdPage(
      `sectors:${query.id ?? ""}:${membershipId ?? ""}`,
      accountId,
      query,
    );
    const rows = await this.sectors.list(
      accountId,
      query.search ?? "",
      { ...page.window, ...(membershipId && { membershipId }) },
      withMembers,
      query.id,
    );
    return page.result(rows.slice(0, page.limit), rows.length > page.limit);
  }
  assign(accountId: string, chatId: string, sectorId: string | null) {
    return this.sectors.assign(accountId, chatId, sectorId);
  }
  save(accountId: string, input: SectorInputDTO, id?: string) {
    return this.sectors.save(accountId, input, id);
  }
  remove(accountId: string, id: string) {
    return this.sectors.remove(accountId, id);
  }
}
