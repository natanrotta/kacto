import type { SectorDTO, SectorInputDTO } from "@kacto/shared-types";
import type { CreatedWindow } from "@shared/util/created-page";

export interface ISectorsRepository {
  list(
    accountId: string,
    search: string,
    window: CreatedWindow & { membershipId?: string },
    withMembers: boolean,
    id?: string,
  ): Promise<SectorDTO[]>;
  save(accountId: string, input: SectorInputDTO, id?: string): Promise<string>;
  remove(accountId: string, id: string): Promise<void>;
  assign(
    accountId: string,
    chatId: string,
    sectorId: string | null,
  ): Promise<void>;
}
