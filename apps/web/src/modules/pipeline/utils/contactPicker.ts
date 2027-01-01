import { INFINITE_PAGE_SIZE } from "@kacto/shared-types";
import { type Contact } from "@/modules/contacts";

/** Contacts a page of a picker's list brings: more come as it scrolls. */
export const CONTACT_PAGE_SIZE = INFINITE_PAGE_SIZE;

export { contactSearchFilter } from "@/modules/contacts";

/** The line under a contact's name: its address and Instagram handle. */
export const contactDetailOf = (contact: Contact): string =>
  [
    contact.email ?? contact.phone?.e164,
    contact.instagramUsername
      ? `@${contact.instagramUsername.replace(/^@/, "")}`
      : null,
  ]
    .filter(Boolean)
    .join(" · ");
