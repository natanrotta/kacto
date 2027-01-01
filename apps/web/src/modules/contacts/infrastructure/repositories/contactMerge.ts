import { httpClient } from "@/core/http/httpClient";
import type {
  ContactPairDTO,
  ContactMergePreviewDTO,
  ConfirmContactMergeDTO,
} from "@kacto/shared-types";
export const mergeContacts = {
  recover: (id: string) =>
    httpClient.post<Record<string, never>, number>(
      `/contacts/${id}/recover-messages`,
      {},
    ),
  preview: (pair: ContactPairDTO, signal: AbortSignal) =>
    httpClient.post<ContactPairDTO, ContactMergePreviewDTO>(
      "/contacts/merge/preview",
      pair,
      { signal },
    ),
  confirm: (command: ConfirmContactMergeDTO) =>
    httpClient.post<ConfirmContactMergeDTO, void>("/contacts/merge", command),
};
