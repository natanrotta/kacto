import {
  type SectorDTO,
  type SectorInputDTO,
  type CursorPage,
  type SetChatSectorDTO,
  PICKER_PAGE_SIZE,
} from "@kacto/shared-types";
import { httpClient } from "@/core/http/httpClient";
import type {
  SectorRepository,
  SectorListParams,
} from "../../domain/repositories/SectorRepository";
export class HttpSectorRepository implements SectorRepository {
  list(
    { search, cursor, manage, id, membershipId }: SectorListParams,
    signal: AbortSignal,
  ) {
    return httpClient.post<never, CursorPage<SectorDTO>>(
      manage ? "/sectors/manage" : "/sectors/list",
      {
        search,
        limit: PICKER_PAGE_SIZE,
        ...(cursor && { cursor }),
        ...(id && { id }),
        ...(membershipId && { membershipId }),
      },
      { signal },
    );
  }
  save(input: SectorInputDTO, id?: string) {
    return id
      ? httpClient.put<never, { id: string }>(`/sectors/${id}`, input)
      : httpClient.post<never, { id: string }>("/sectors", input);
  }
  async remove(id: string) {
    await httpClient.delete(`/sectors/${id}`);
  }
  async assign(chatId: string, input: SetChatSectorDTO) {
    await httpClient.put(`/chats/${chatId}/sector`, input);
  }
}
