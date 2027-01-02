import { inject, injectable } from "tsyringe";
import type { ContactIdentitiesDTO, DeviceType } from "@kacto/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import { contactNotFound } from "@modules/contacts/application/service/contact-errors";
import type { IContactsRepository } from "@modules/contacts/domain/repository/contacts-repository.interface";

/** Far more than a person has: only a contact joined by mistake gets there. */
const LIMIT = 100;

/** By which ids the channels recognize a contact, and the contacts that joined
 *  it: what explains why a conversation is of this person. */
@injectable()
export class GetContactIdentitiesUseCase {
  constructor(
    @inject(DI_TOKENS.ContactsRepository)
    private readonly contacts: IContactsRepository,
  ) {}

  async execute(input: {
    accountId: string;
    contactId: string;
    inbox?: boolean;
    /** The channels whose chats the reader may see. */
    channels: readonly DeviceType[];
  }): Promise<ContactIdentitiesDTO> {
    const { accountId, contactId, channels } = input;
    if (!(await this.contacts.findById(accountId, contactId)))
      throw contactNotFound();
    return this.contacts.findIdentities(
      accountId,
      contactId,
      channels,
      LIMIT,
      input.inbox,
    );
  }
}
