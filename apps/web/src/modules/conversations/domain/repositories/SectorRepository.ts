import type {
  SectorDTO,
  SectorInputDTO,
  CursorPage,
  SetChatSectorDTO,
} from "@kacto/shared-types";
export interface SectorListParams {
  search: string;
  cursor: string | null;
  manage: boolean;
  id?: string | undefined;
  membershipId?: string | undefined;
}
export interface SectorRepository {
  list(
    params: SectorListParams,
    signal: AbortSignal,
  ): Promise<CursorPage<SectorDTO>>;
  save(input: SectorInputDTO, id?: string): Promise<{ id: string }>;
  remove(id: string): Promise<void>;
  assign(chatId: string, input: SetChatSectorDTO): Promise<void>;
}
