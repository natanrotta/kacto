import type { FieldFilterDTO } from "@kacto/shared-types";
import type {
  AvatarRef,
  DeviceType,
  ContactEmailFilter,
  ContactIdentitiesDTO,
  ContactSource,
  TagMatch,
} from "@kacto/shared-types";
import type { ChangeOrigin } from "@modules/activity/domain/value-object/actor";
import type { NewRecordFields } from "@modules/custom-fields/domain/value-object/custom-field-value";
import type { PagePosition } from "@shared/util/page-cursor";
import type { Contact, ContactNameSource } from "../entity/contact.entity";
import type { Phone } from "../value-object/phone";

/** E-mail campaigns of the account: the contact is a recipient, not skipped,
 *  of every one of `participated` and of none of `notParticipated`, and
 *  opened, or clicked, every one of the others. */
export interface ContactCampaignFilter {
  participated?: string[];
  notParticipated?: string[];
  opened?: string[];
  clicked?: string[];
}

export interface ContactFilter {
  /** A complete number from an authorized dashboard search. */
  officialPhone?: string;
  fields?: FieldFilterDTO;
  search?: string;
  tagIds?: string[];
  tagMatch: TagMatch;
  email: ContactEmailFilter;
  createdFrom?: Date;
  createdTo?: Date;
  campaigns?: ContactCampaignFilter;
  includeTotal?: boolean;
  after?: PagePosition;
  limit: number;
}

export interface ContactPage {
  matchedOfficialPhone?: string;
  contacts: Contact[];
  next: PagePosition | null;
  total?: number;
}

export interface CreateContactData {
  accountId: string;
  name: string;
  nameSource: ContactNameSource;
  email: string | null;
  phone: Phone | null;
  tagIds: string[];
  source: ContactSource;
  /** Absent, it gets the templates that apply to every new contact. */
  customFields?: NewRecordFields | undefined;
  origin: ChangeOrigin;
}

/** What is absent stays; `null` clears. */
export type ImportMatch = Pick<
  Contact,
  "id" | "name" | "nameSource" | "email" | "phone"
> & { importTagIds?: string[] };

/** Already grouped and matched by the queued CSV import. */
export type NewImportContact = Pick<
  CreateContactData,
  "name" | "nameSource" | "tagIds" | "email" | "phone"
>;

export interface ContactChanges {
  expectedImport?: ImportMatch;
  name?: string;
  nameSource?: ContactNameSource;
  email?: string | null;
  phone?: Phone | null;
  /** The whole set. */
  tagIds?: string[];
  /** Added to the ones it has. */
  addTagIds?: string[];
  removeTagIds?: string[];
  avatarRef?: AvatarRef;
}

export type ContactBulkTagAction = "addTag" | "removeTag";

/** Contacts picked one by one, or every contact a filter of the list
 *  matches. */
export type ContactAudienceSelection =
  | { contactIds: string[] }
  | {
      search?: string;
      tagIds?: string[];
      tagMatch: TagMatch;
      campaigns?: ContactCampaignFilter;
    };

/** Who a contact is to a message sent to it. */
export interface ContactAudienceMember {
  id: string;
  name: string;
  email: string | null;
  /** E.164. */
  phone: string | null;
}

/**
 * The e-mail is one live contact's per account (409 `CONTACT_EMAIL_TAKEN`), and
 * so is the phone (409 `CONTACT_PHONE_TAKEN`). A phone that only a deleted
 * contact still holds goes to whom asks for it. Deleting is final: a deleted
 * contact is never brought back, and its chats and deals are deleted with it.
 * Every write logs, in its transaction, what it really changed.
 */
export interface IContactsRepository {
  list(accountId: string, filter: ContactFilter): Promise<ContactPage>;
  findAvatarSources(
    accountId: string,
    ids: string[],
    channels: DeviceType[],
  ): Promise<{ contactId: string; chatId: string; key: string }[]>;
  findById(accountId: string, id: string): Promise<Contact | null>;
  /** By which ids those channels recognize a live contact, and what joined it,
   *  at any depth; the newest first, `limit` of each at most. */
  findIdentities(
    accountId: string,
    id: string,
    channels: readonly DeviceType[],
    limit: number,
    inbox?: boolean,
  ): Promise<ContactIdentitiesDTO>;
  /** The live contact an import line is about: the one with the e-mail, else
   *  the one with the phone. A deleted one is nobody's: the line creates a new
   *  contact, which takes the phone. */
  findImportMatches(
    accountId: string,
    emails: string[],
    phones: string[],
    csvTagIds?: string[],
  ): Promise<ImportMatch[]>;
  findForImport(
    accountId: string,
    email: string | null,
    e164: string | null,
  ): Promise<Contact | null>;
  create(data: CreateContactData): Promise<Contact>;
  createImportBatch(
    accountId: string,
    contacts: NewImportContact[],
    origin: ChangeOrigin,
  ): Promise<void>;
  /** null when the account has no such live contact. */
  update(
    accountId: string,
    id: string,
    changes: ContactChanges,
    origin: ChangeOrigin,
  ): Promise<Contact | null>;
  softDelete(
    accountId: string,
    id: string,
    origin: ChangeOrigin,
  ): Promise<boolean>;
  /** Each returns how many of the account's live contacts it reached; the
   *  other ids are ignored. */
  bulkTag(
    accountId: string,
    ids: string[],
    action: ContactBulkTagAction,
    tagId: string,
    origin: ChangeOrigin,
  ): Promise<number>;
  bulkDelete(
    accountId: string,
    ids: string[],
    origin: ChangeOrigin,
  ): Promise<number>;
  /** The account's live contacts of a selection, the oldest first, at most
   *  `limit`: the audience of an e-mail campaign (`email-marketing`). */
  findAudience(
    accountId: string,
    selection: ContactAudienceSelection,
    limit: number,
  ): Promise<ContactAudienceMember[]>;
}
