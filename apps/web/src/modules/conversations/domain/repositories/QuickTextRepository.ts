import type {
  CursorPage,
  QuickTextDTO,
  QuickTextInputDTO,
} from "@kacto/shared-types";

export interface QuickTextRepository {
  list(
    search: string,
    cursor: string | null,
    limit: number,
    signal: AbortSignal,
  ): Promise<CursorPage<QuickTextDTO>>;
  save(input: QuickTextInputDTO, id?: string): Promise<QuickTextDTO>;
  remove(id: string): Promise<void>;
}
