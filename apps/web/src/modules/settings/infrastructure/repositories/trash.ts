import { httpClient } from "@/core/http/httpClient";
import type {
  TrashRefDTO,
  TrashItemDTO,
  TrashPageDTO,
  TrashListDTO,
  TrashRestoreDTO,
} from "@kacto/shared-types";

export const trash = {
  list: (data: TrashListDTO, signal: AbortSignal) =>
    httpClient.post<TrashListDTO, TrashPageDTO>("/trash/list", data, {
      signal,
    }),
  preview: (data: TrashRefDTO, signal: AbortSignal) =>
    httpClient.post<TrashRefDTO, TrashItemDTO[]>("/trash/preview", data, {
      signal,
    }),
  restore: (data: TrashRestoreDTO, signal: AbortSignal) =>
    httpClient.post<TrashRestoreDTO, void>("/trash/restore", data, { signal }),
};
