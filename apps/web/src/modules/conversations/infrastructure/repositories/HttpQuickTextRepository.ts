import type {
  CursorPage,
  QuickTextDTO,
  QuickTextInputDTO,
} from "@kacto/shared-types";
import { httpClient } from "@/core/http/httpClient";
import type { QuickTextRepository } from "@/modules/conversations/domain/repositories/QuickTextRepository";

export class HttpQuickTextRepository implements QuickTextRepository {
  list(
    search: string,
    cursor: string | null,
    limit: number,
    signal: AbortSignal,
  ) {
    return httpClient.post<never, CursorPage<QuickTextDTO>>(
      "/quick-texts/list",
      { search, limit, ...(cursor && { cursor }) },
      { signal },
    );
  }
  save(input: QuickTextInputDTO, id?: string) {
    return id
      ? httpClient.put<never, QuickTextDTO, QuickTextInputDTO>(
          `/quick-texts/${id}`,
          input,
        )
      : httpClient.post<never, QuickTextDTO, QuickTextInputDTO>(
          "/quick-texts",
          input,
        );
  }
  async remove(id: string) {
    await httpClient.delete(`/quick-texts/${id}`);
  }
}
