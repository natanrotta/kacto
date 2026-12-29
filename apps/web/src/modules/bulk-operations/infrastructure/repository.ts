import type { BulkOperationDTO } from "@kacto/shared-types";
import { httpClient } from "@/core/http/httpClient";
const path = "/bulk-operations";
export const operations = {
  list: (signal: AbortSignal) => httpClient.get<never, BulkOperationDTO[]>(path, { signal }),
  acknowledge: (id: string) => httpClient.post(`${path}/${id}/seen`, {}),
};
