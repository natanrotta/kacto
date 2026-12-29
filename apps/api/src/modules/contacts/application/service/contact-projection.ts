import { channelsFor, type ContactDTO } from "@pingo/shared-types";
import {
  visibleTags,
  type ContactReader,
} from "../../domain/value-object/contact-access";
import type { ContactAvatarsUseCase } from "../use-case/contacts/contact-avatars.use-case";

export class ContactProjection {
  constructor(
    private readonly accountId: string,
    private readonly reader: ContactReader | undefined,
    private readonly avatars: ContactAvatarsUseCase,
  ) {}
  async many(contacts: ContactDTO[]) {
    const visible = visibleTags(contacts, this.reader);
    return this.reader?.features.includes("INBOX")
      ? this.avatars.execute(
          this.accountId,
          visible,
          channelsFor([...this.reader.features]),
        )
      : visible;
  }
  async one(contact: ContactDTO) {
    const [visible] = await this.many([contact]);
    return visible;
  }
}
