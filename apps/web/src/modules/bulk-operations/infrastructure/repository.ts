import type { BulkOperationDTO } from "@kacto/shared-types";
import { httpClient } from "@/core/http/httpClient";
const path = "/bulk-operations";
export const operations = {
  list: (signal: AbortSignal) =>
    httpClient.get<never, BulkOperationDTO[]>(path, { signal }),
  cancel: (id: string) =>
    httpClient.post<never, BulkOperationDTO>(`${path}/${id}/cancel`, undefined),
  acknowledge: (id: string) => httpClient.post(`${path}/${id}/seen`, {}),
};
