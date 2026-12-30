import { INFINITE_PAGE_SIZE } from "@kacto/shared-types";
import { pageHeaders, cursorPage } from "@/core/http/page";
import { apiUrl } from "@/core/http/apiUrl";
import { httpClient } from "@/core/http/httpClient";
import type { ContactRepository } from "@/modules/contacts/domain/repositories/ContactRepository";
import type {
  BulkContactsInput,
  BulkContactsResult,
  Contact,
  ContactHistory,
  ContactHistoryKind,
  ContactIdentities,
  ContactListQuery,
  ContactPage,
  CreateContactInput,
  UpdateContactInput,
} from "@/modules/contacts/domain/entities/Contact";

const withAvatar = (contact: Contact): Contact =>
  contact.avatarUrl
    ? { ...contact, avatarUrl: apiUrl(contact.avatarUrl) }
    : contact;

export class HttpContactRepository implements ContactRepository {
  async list(
    query: ContactListQuery,
    signal?: AbortSignal,
  ): Promise<ContactPage> {
    // A POST: the filter carries lists of ids, too long for a query string.
    const page = await httpClient
      .post<ContactListQuery, ContactPage>(
        "/contacts/list",
        { ...query, limit: query.limit ?? INFINITE_PAGE_SIZE },
        {
          headers: pageHeaders,
          signal,
        },
      )
      .then(cursorPage<ContactPage>("contacts"));
    return { ...page, contacts: page.contacts.map(withAvatar) };
  }

  get(id: string, signal?: AbortSignal): Promise<Contact> {
    return httpClient
      .get<never, Contact>(`/contacts/${id}`, { signal })
      .then(withAvatar);
  }

  getHistory(
    id: string,
    kind: ContactHistoryKind | null,
    signal?: AbortSignal,
  ): Promise<ContactHistory> {
    return httpClient.get<never, ContactHistory>(`/contacts/${id}/history`, {
      params: kind ? { kind } : undefined,
      signal,
    });
  }

  getIdentities(id: string, signal?: AbortSignal): Promise<ContactIdentities> {
    return httpClient.get<never, ContactIdentities>(
      `/contacts/${id}/identities`,
      { signal },
    );
  }

  create(input: CreateContactInput): Promise<Contact> {
    return httpClient
      .post<CreateContactInput, Contact>("/contacts", input)
      .then(withAvatar);
  }

  update(id: string, input: UpdateContactInput): Promise<Contact> {
    return httpClient
      .patch<UpdateContactInput, Contact>(`/contacts/${id}`, input)
      .then(withAvatar);
  }

  delete(id: string): Promise<void> {
    return httpClient.delete<never, void>(`/contacts/${id}`);
  }

  bulk(input: BulkContactsInput): Promise<BulkContactsResult> {
    return httpClient.post<BulkContactsInput, BulkContactsResult>(
      "/contacts/bulk",
      input,
    );
  }
}
