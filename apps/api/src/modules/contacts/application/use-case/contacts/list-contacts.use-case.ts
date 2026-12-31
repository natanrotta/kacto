import { inject, injectable } from "tsyringe";
import type { ContactPageDTO } from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { ListContactsDTO } from "@modules/contacts/application/dto/contact.dto";
import type { IContactsRepository } from "@modules/contacts/domain/repository/contacts-repository.interface";
import {
  cursorScope,
  scopedCursor,
  decodeCursor,
  encodeCursor,
} from "@shared/util/page-cursor";

export interface ListContactsInput extends ListContactsDTO {
  accountId: string;
}

/** The account's contacts that match the filter, the newest first, and how
 *  many match on every page. */
@injectable()
export class ListContactsUseCase {
  constructor(
    @inject(DI_TOKENS.ContactsRepository)
    private readonly contacts: IContactsRepository,
  ) {}

  async execute({
    accountId,
    cursor,
    search,
    ...filter
  }: ListContactsInput): Promise<ContactPageDTO> {
    const term = search?.trim() || undefined;
    const scope = cursorScope(
      "contacts",
      accountId,
      term,
      filter.email,
      filter.tagMatch,
      filter.tagIds?.slice().sort(),
      filter.createdFrom,
      filter.createdTo,
      filter.campaigns?.participated?.slice().sort(),
      filter.campaigns?.notParticipated?.slice().sort(),
      filter.campaigns?.opened?.slice().sort(),
      filter.campaigns?.clicked?.slice().sort(),
      ...(filter.fields ? [filter.fields] : []),
    );
    const position = scopedCursor(scope);
    const page = await this.contacts.list(accountId, {
      ...filter,
      search: term,
      after: cursor ? decodeCursor(position.decode(cursor)) : undefined,
    });
    return {
      contacts: page.contacts.map((contact) => contact.toJSON()),
      nextCursor: page.next ? position.encode(encodeCursor(page.next)) : null,
      total: page.total,
    };
  }
}
