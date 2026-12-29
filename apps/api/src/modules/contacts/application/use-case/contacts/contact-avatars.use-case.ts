import { inject, injectable } from "tsyringe";
import type { ContactDTO, DeviceType } from "@pingo/shared-types";
import { DI_TOKENS } from "@core/container/tokens";
import type { IContactsRepository } from "@modules/contacts/domain/repository/contacts-repository.interface";
import { chatAvatarUrl } from "@shared/util/chat-avatar-url";

/** Enrich dashboard results only. Chat identifiers stay out of public exports. */
@injectable()
export class ContactAvatarsUseCase {
  constructor(
    @inject(DI_TOKENS.ContactsRepository)
    private readonly contacts: IContactsRepository,
  ) {}

  async execute(
    accountId: string,
    contacts: ContactDTO[],
    channels: DeviceType[],
  ): Promise<ContactDTO[]> {
    if (!contacts.length || !channels.length) return contacts;
    const photos = await this.contacts.findAvatarSources(
      accountId,
      contacts.map(({ id }) => id),
      channels,
    );
    const urls = new Map(
      photos.map(({ contactId, chatId, key }) => [
        contactId,
        chatAvatarUrl(chatId, key),
      ]),
    );
    return contacts.map((contact) => {
      const avatarUrl = urls.get(contact.id);
      return avatarUrl ? { ...contact, avatarUrl } : contact;
    });
  }
}
