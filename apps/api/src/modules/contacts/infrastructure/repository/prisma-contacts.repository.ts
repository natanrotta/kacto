import { randomUUID } from "node:crypto";
import { heldMessages } from "./inbound-review";
import { tagNotFound } from "@modules/contacts/application/service/contact-errors";
import { correlationId } from "@core/operation-context";
import { checkImportMatch } from "../../domain/value-object/import-match";
import { bounded } from "@core/database/bounded-read";
import { inOrderOf } from "@shared/util/in-order-of";
import { fieldFilterSql } from "@core/database/field-filter";
import { injectable } from "tsyringe";
import {
  type AvatarRef,
  type ContactIdentitiesDTO,
  type ContactIdentityType,
  DEVICE_TYPES,
  type DeviceType,
} from "@kacto/shared-types";
import {
  appendAccountEvents,
  type AssigneeColumns,
  assigneeTargetOf,
} from "@core/database/append-account-event";
import { appendDealsRemoved } from "@core/database/append-deals-removed";
import { replaceCustomFields } from "@core/database/custom-field-tables";
import { prisma } from "@core/database/prisma/prisma-client";
import { bulkClient, inTransaction } from "@core/database/transaction";
import { mapPrismaError } from "@core/database/prisma/prisma-error-mapper";
import {
  type messaging_identifier_type,
  Prisma,
} from "@generated/prisma/client";
import type { ChangeOrigin } from "@modules/activity/domain/value-object/actor";
import {
  contactEmailTaken,
  contactPhoneTaken,
} from "@modules/contacts/application/service/contact-errors";
import { Contact } from "@modules/contacts/domain/entity/contact.entity";
import type {
  ContactAudienceMember,
  ContactAudienceSelection,
  ContactBulkTagAction,
  ContactChanges,
  ContactFilter,
  ContactPage,
  CreateContactData,
  NewImportContact,
  IContactsRepository,
} from "@modules/contacts/domain/repository/contacts-repository.interface";
import { contactChangeFacts } from "@modules/contacts/domain/value-object/contact-facts";
import {
  type Phone,
  phoneFromE164,
} from "@modules/contacts/domain/value-object/phone";
import {
  CHAT_CHANNEL,
  deviceTypeOf,
} from "@modules/messaging/domain/value-object/chat-identity";
import type { AppError } from "@shared/error";
import { containsPattern } from "@shared/util/search-terms";

const include = {
  phone: true,
  tags: { where: { tag: { deleted_at: null } }, include: { tag: true } },
  // The latest username Instagram gave for the person, if any.
  identities: {
    where: { channel: "INSTAGRAM", identifier_type: "IG_USERNAME" },
    select: { external_id: true },
    orderBy: { updated_at: "desc" },
    take: 1,
  },
} satisfies Prisma.contactInclude;

const IDENTITY_TYPE: Record<messaging_identifier_type, ContactIdentityType> = {
  PHONE: "phone",
  LID: "lid",
  BSUID: "bsuid",
  IGSID: "igsid",
  IG_USERNAME: "instagram_username",
  WA_USERNAME: "whatsapp_username",
};

type ContactRow = Prisma.contactGetPayload<{ include: typeof include }>;

/** A search typed as a number ("+55 (48) 9910") is also looked for in the
 *  phones, by its digits. */
const PHONE_LIKE = /^[\d\s+().-]+$/;

/** The uniques a contact's write can break, by the name the driver gives. */
const CONFLICTS: [string, () => AppError][] = [
  ["contact_email_key", contactEmailTaken],
  ["contact_phone_id_key", contactPhoneTaken],
  ["phone_account_id_owner_type_e164_key", contactPhoneTaken],
];

/** Which unique a write broke; any other is left to `mapPrismaError`. */
const uniqueConflict = (error: unknown): AppError | null => {
  if (
    !(error instanceof Prisma.PrismaClientKnownRequestError) ||
    error.code !== "P2002"
  ) {
    return null;
  }
  const meta = JSON.stringify(error.meta ?? {});
  return CONFLICTS.find(([name]) => meta.includes(name))?.[1]() ?? null;
};

@injectable()
export class PrismaContactsRepository implements IContactsRepository {
  private toEntity(row: ContactRow): Contact {
    return new Contact({
      id: row.id,
      accountId: row.account_id,
      name: row.name,
      nameSource: row.name_source,
      email: row.email,
      phone: row.phone ? phoneFromE164(row.phone.e164) : null,
      instagramUsername: row.identities[0]?.external_id ?? null,
      // The CHECK keeps it in the range.
      avatarRef: row.avatar_ref as AvatarRef,
      tags: row.tags
        .map(({ tag }) => ({ id: tag.id, label: tag.label, color: tag.color }))
        .sort((a, b) => a.label.localeCompare(b.label)),
      source: row.source,
      deletedAt: row.deleted_at,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    });
  }

  private filterSql(accountId: string, filter: ContactFilter): Prisma.Sql {
    const { search, tagIds, tagMatch, email, createdFrom, createdTo } = filter;
    const { participated, notParticipated, opened, clicked } =
      filter.campaigns ?? {};
    const term = search?.trim();
    const digits = term && PHONE_LIKE.test(term) ? term.replace(/\D/g, "") : "";
    // The trigrams of `contact_search_idx` and `phone_search_idx`: the same
    // expressions, the same fold.
    const matches = term
      ? Prisma.sql`AND (contact_search_text(c.name, c.email) LIKE ${containsPattern(term)}
          ${
            digits
              ? Prisma.sql`OR EXISTS (SELECT 1 FROM phone p
                  WHERE p.id = c.phone_id AND p.e164 LIKE ${containsPattern(digits)})`
              : Prisma.empty
          })`
      : Prisma.empty;
    const tags = !tagIds
      ? Prisma.empty
      : tagMatch === "all"
        ? Prisma.sql`AND (SELECT count(*) FROM contact_tag ct JOIN tag active ON active.id=ct.tag_id AND active.account_id=ct.account_id AND active.deleted_at IS NULL
            WHERE ct.contact_id = c.id AND ct.tag_id = ANY(${tagIds}::text[]))
            = ${tagIds.length}`
        : Prisma.sql`AND EXISTS (SELECT 1 FROM contact_tag ct JOIN tag active ON active.id=ct.tag_id AND active.account_id=ct.account_id AND active.deleted_at IS NULL
            WHERE ct.contact_id = c.id AND ct.tag_id = ANY(${tagIds}::text[]))`;
    // The recipients of `email-marketing`'s campaigns, read here as a table:
    // importing that module would close a cycle (it reads the contacts). A
    // recipient SKIPPED (no e-mail, unsubscribed, canceled) never took part.
    // Scoped by the account, so another account's campaign matches nothing.
    // What a contact merged into this one was sent is this one's.
    const tookPart = (
      ids: string[],
      inHowMany: number,
      did = Prisma.empty,
    ): Prisma.Sql =>
      Prisma.sql`(WITH RECURSIVE took AS (
          SELECT r.campaign_id, r.contact_id FROM email_campaign_recipient r
          WHERE r.account_id = ${accountId}
            AND r.campaign_id = ANY(${ids}::text[]) AND r.status <> 'SKIPPED' ${did}
          UNION
          SELECT took.campaign_id, m.merged_into_id FROM took
          JOIN contact m ON m.id = took.contact_id
          WHERE m.account_id = ${accountId} AND m.merged_into_id IS NOT NULL)
        SELECT contact_id FROM took GROUP BY contact_id
        HAVING count(DISTINCT campaign_id) >= ${inHowMany})`;
    const everyOne = (ids: string[] | undefined, did?: Prisma.Sql) =>
      ids?.length
        ? Prisma.sql`AND c.id IN ${tookPart(ids, ids.length, did)}`
        : Prisma.empty;
    const references = [
      ...new Set([
        ...(participated ?? []),
        ...(opened ?? []),
        ...(clicked ?? []),
        ...(notParticipated ?? []),
      ]),
    ];
    const campaigns = Prisma.sql`${references.length ? Prisma.sql`AND (SELECT count(*) FROM email_campaign WHERE account_id=${accountId} AND deleted_at IS NULL AND id=ANY(${references}::text[]))=${references.length}` : Prisma.empty} ${everyOne(participated)}
      ${everyOne(opened, Prisma.sql`AND r.opened_at IS NOT NULL`)}
      ${everyOne(clicked, Prisma.sql`AND r.clicked_at IS NOT NULL`)}
      ${
        notParticipated?.length
          ? Prisma.sql`AND c.id NOT IN ${tookPart(notParticipated, 1)}`
          : Prisma.empty
      }`;
    return Prisma.sql`c.account_id = ${accountId}
      AND c.deleted_at IS NULL
      ${email === "with" ? Prisma.sql`AND c.email IS NOT NULL` : Prisma.empty}
      ${email === "without" ? Prisma.sql`AND c.email IS NULL` : Prisma.empty}
      ${createdFrom ? Prisma.sql`AND c.created_at >= ${createdFrom}` : Prisma.empty}
      ${createdTo ? Prisma.sql`AND c.created_at <= ${createdTo}` : Prisma.empty}
      ${tags}
      ${campaigns}
      ${matches}
      ${fieldFilterSql("contact", filter.fields)}`;
  }

  async list(accountId: string, filter: ContactFilter): Promise<ContactPage> {
    const { after, limit, officialPhone } = filter;
    try {
      const { rows, total, matchedOfficialPhone } = await bounded(
        async (tx) => {
          // A verified Cloud handover does not overwrite a manually maintained
          // phone. Resolve exact searches against the same identity as delivery,
          // without changing partial searches, exports or bulk audiences.
          const owners = officialPhone
            ? await tx.$queryRaw<{ id: string }[]>`
          SELECT DISTINCT p.contact_id AS id FROM messaging_identity p
          JOIN contact c ON c.id=p.contact_id AND c.account_id=p.account_id AND c.deleted_at IS NULL
          WHERE p.account_id=${accountId} AND p.identifier_type='PHONE'
            AND p.channel='WHATSAPP_CLOUD' AND p.scope=''
            AND p.external_id=ANY(phone_forms(${officialPhone.slice(1)}))
            AND EXISTS (SELECT 1 FROM messaging_identity b
              JOIN chat h ON h.contact_id=b.contact_id AND h.account_id=b.account_id
              JOIN device d ON d.id=h.device_id AND d.account_id=h.account_id
              WHERE b.account_id=p.account_id AND b.contact_id=p.contact_id AND b.channel=p.channel
                AND b.identifier_type='BSUID' AND b.scope=device_identity_scope(d.id)
                AND h.type='WHATSAPP_OFFICIAL'
                AND d.deleted_at IS NULL AND NOT d.is_notifier)
          LIMIT 2`
            : [];
          const owner = owners.length === 1 ? owners[0] : undefined;
          const matchedOfficialPhone = owner ? officialPhone : undefined;
          const where = owner
            ? Prisma.sql`${this.filterSql(accountId, { ...filter, search: undefined })} AND c.id=${owner.id}`
            : this.filterSql(accountId, filter);
          // One connection in a transaction. Only count when requested.
          const rows = await tx.$queryRaw<{ id: string; created_at: Date }[]>`
            SELECT c.id, c.created_at FROM contact c
            WHERE ${where}
              ${
                after
                  ? Prisma.sql`AND (c.created_at, c.id) < (${after.at}, ${after.id})`
                  : Prisma.empty
              }
            ORDER BY c.created_at DESC, c.id DESC
            LIMIT ${limit + 1}`;
          if (filter.includeTotal === false)
            return { rows, total: undefined, matchedOfficialPhone };
          const [{ total }] = await tx.$queryRaw<[{ total: number }]>`
          SELECT count(*)::int AS total FROM contact c WHERE ${where}`;
          return { rows, total, matchedOfficialPhone };
        },
      );
      const page = rows.slice(0, limit);
      const ids = page.map(({ id }) => id);
      const contacts =
        ids.length === 0
          ? []
          : await prisma.contact.findMany({
              where: {
                account_id: accountId,
                deleted_at: null,
                id: { in: ids },
              },
              include,
            });
      const last = page.at(-1);
      return {
        ...(matchedOfficialPhone ? { matchedOfficialPhone } : {}),
        contacts: inOrderOf(ids, contacts).map((row) => this.toEntity(row)),
        next:
          rows.length > limit && last
            ? { at: last.created_at, id: last.id }
            : null,
        total,
      };
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async findAudience(
    accountId: string,
    selection: ContactAudienceSelection,
    limit: number,
  ): Promise<ContactAudienceMember[]> {
    const where =
      "contactIds" in selection
        ? Prisma.sql`c.account_id = ${accountId} AND c.deleted_at IS NULL
            AND c.id = ANY(${selection.contactIds}::text[])`
        : this.filterSql(accountId, {
            ...selection,
            email: "any",
            limit,
          });
    try {
      return await bounded(
        (tx) =>
          tx.$queryRaw<ContactAudienceMember[]>`
          SELECT c.id, c.name, c.email, p.e164 AS phone FROM contact c
          LEFT JOIN phone p ON p.id = c.phone_id
          WHERE ${where}
          ORDER BY c.created_at, c.id
          LIMIT ${limit}`,
      );
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async findAvatarSources(
    accountId: string,
    ids: string[],
    channels: DeviceType[],
  ) {
    // Every private chat of a contact reads the same photo. Pick one live
    // chat deterministically, for the entire result page in a single query.
    try {
      return await prisma.$queryRaw<
        { contactId: string; chatId: string; key: string }[]
      >`
        SELECT DISTINCT ON (c.id) c.id AS "contactId", ch.id AS "chatId", c.avatar_key AS key
        FROM contact c
        JOIN chat ch ON ch.contact_id = c.id AND ch.account_id = c.account_id
        WHERE c.account_id = ${accountId} AND c.id = ANY(${ids}::text[])
          AND c.deleted_at IS NULL AND c.avatar_key IS NOT NULL AND c.avatar_checked_at IS NOT NULL
          AND ch.deleted_at IS NULL AND NOT ch.is_group AND ch.type::text = ANY(${channels}::text[])
        ORDER BY c.id, ch.id`;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async findById(accountId: string, id: string): Promise<Contact | null> {
    try {
      const row = await prisma.contact.findFirst({
        where: { id, account_id: accountId, deleted_at: null },
        include,
      });
      return row ? this.toEntity(row) : null;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async findIdentities(
    accountId: string,
    id: string,
    deviceTypes: readonly DeviceType[],
    limit: number,
    inbox = false,
  ): Promise<ContactIdentitiesDTO> {
    const channels = deviceTypes.map((type) => CHAT_CHANNEL[type]);
    try {
      const people = await prisma.$queryRaw<{ id: string }[]>`
        WITH RECURSIVE person AS (
          SELECT id FROM contact
          WHERE id = ${id} AND account_id = ${accountId} AND deleted_at IS NULL
          UNION
          SELECT c.id FROM contact c
          JOIN person ON c.merged_into_id = person.id
          WHERE c.account_id = ${accountId})
        SELECT id FROM person`;
      const [identities, merges, [marketing], reviews] = await Promise.all([
        prisma.messaging_identity.findMany({
          where: {
            account_id: accountId,
            contact_id: { in: people.map((person) => person.id) },
            channel: { in: channels },
          },
          orderBy: [{ created_at: "desc" }, { id: "desc" }],
          take: limit,
        }),
        prisma.contact_merge.findMany({
          where: {
            account_id: accountId,
            into_contact_id: { in: people.map((person) => person.id) },
            // One that no channel found may bring chats of any of them.
            ...(DEVICE_TYPES.every((type) => deviceTypes.includes(type))
              ? {}
              : { channel: { in: channels } }),
          },
          orderBy: [{ created_at: "desc" }, { id: "desc" }],
          take: limit,
        }),
        channels.includes("WHATSAPP_CLOUD")
          ? prisma.$queryRaw<{ stopped_at: Date | null }[]>`
              SELECT max(marketing_stopped_at(c.account_id, s.scope, c.id,
                NULL)) AS stopped_at
              FROM contact c
              JOIN (SELECT DISTINCT scope FROM whatsapp_marketing_preference
                    WHERE account_id = ${accountId}) s ON true
              WHERE c.id = ${id} AND c.account_id = ${accountId}
                AND c.deleted_at IS NULL`
          : [],
        inbox ? heldMessages(prisma, accountId, [id], deviceTypes) : [],
      ]);
      const recoverable = reviews.filter((row) => row.ready).length;
      const remaining = (reviews[0]?.readyCount ?? 0) - recoverable;
      return {
        ...(reviews.length
          ? {
              review: {
                pending: reviews[0]?.pendingCount ?? 0,
                recoverable,
                ...(remaining > 0 ? { remaining } : {}),
              },
            }
          : {}),
        marketingStoppedAt: marketing?.stopped_at?.toISOString() ?? null,
        identities: identities.map((row) => ({
          id: row.id,
          channel: deviceTypeOf(row.channel),
          type: IDENTITY_TYPE[row.identifier_type],
          value: row.external_id,
          since: row.created_at.toISOString(),
        })),
        merges: merges.map((row) => ({
          id: row.id,
          kind: row.kind === "MERGE" ? "merge" : "handover",
          channel: row.channel && deviceTypeOf(row.channel),
          fromContactId: row.from_contact_id,
          at: row.created_at.toISOString(),
          chats: row.chat_ids.length + row.merged_chat_ids.length,
        })),
      };
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async findImportMatches(
    accountId: string,
    emails: string[],
    phones: string[],
    csvTagIds?: string[],
  ) {
    if (!emails.length && !phones.length) return [];
    try {
      // The queued CSV runs within one transaction. Hold the snapshot for
      // rows that need only a tag or no write at all, in stable lock order.
      const rows = await bulkClient().$queryRaw<
        (Pick<
          Prisma.contactGetPayload<true>,
          "id" | "email" | "name" | "name_source"
        > & { e164: string | null; importTagIds?: string[] })[]
      >`
        SELECT c.id,c.email,c.name,c.name_source,p.e164
        ${
          csvTagIds?.length
            ? Prisma.sql`, ARRAY(
          SELECT ct.tag_id FROM contact_tag ct WHERE ct.account_id=c.account_id
            AND ct.contact_id=c.id AND ct.tag_id=ANY(${csvTagIds}::text[])
        ) AS "importTagIds"`
            : Prisma.empty
        }
        FROM contact c LEFT JOIN phone p ON p.id=c.phone_id AND p.account_id=c.account_id AND p.owner_type='CONTACT'
        WHERE c.account_id=${accountId} AND c.deleted_at IS NULL
          AND (c.email=ANY(${emails}::text[]) OR c.phone_id IN (
            SELECT id FROM phone WHERE account_id=${accountId} AND owner_type='CONTACT' AND e164=ANY(${phones}::text[])))
        ORDER BY c.id LIMIT ${emails.length + phones.length}
        ${csvTagIds ? Prisma.sql`FOR UPDATE OF c` : Prisma.empty}`;
      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        nameSource: row.name_source,
        email: row.email,
        phone: row.e164 ? phoneFromE164(row.e164) : null,
        ...(row.importTagIds ? { importTagIds: row.importTagIds } : {}),
      }));
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
  async findForImport(
    accountId: string,
    email: string | null,
    e164: string | null,
  ): Promise<Contact | null> {
    const keys: Prisma.contactWhereInput[] = [
      ...(email ? [{ email }] : []),
      ...(e164
        ? [{ phone: { is: { e164, owner_type: "CONTACT" as const } } }]
        : []),
    ];
    try {
      if (!keys.length) return null;
      const matches = await bulkClient().contact.findMany({
        where: { account_id: accountId, deleted_at: null, OR: keys },
        include,
        take: keys.length,
      });
      const row =
        (email && matches.find((item) => item.email === email)) || matches[0];
      return row ? this.toEntity(row) : null;
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  /**
   * The phone row of `e164`, for `contactId` (null: a contact being created).
   * A live contact that has it keeps it (409); a deleted one loses it.
   */
  private async takePhone(
    tx: Prisma.TransactionClient,
    accountId: string,
    contactId: string | null,
    phone: Phone,
  ): Promise<string> {
    const existing = await tx.phone.findUnique({
      where: {
        account_id_owner_type_e164: {
          account_id: accountId,
          owner_type: "CONTACT",
          e164: phone.e164,
        },
      },
      include: { contact: { select: { id: true, deleted_at: true } } },
    });
    if (!existing) {
      const created = await tx.phone.create({
        data: {
          account_id: accountId,
          owner_type: "CONTACT",
          e164: phone.e164,
          country_code: phone.callingCode,
          national_number: phone.nationalNumber,
        },
      });
      return created.id;
    }
    const holder = existing.contact;
    if (holder && holder.id !== contactId) {
      if (!holder.deleted_at) throw contactPhoneTaken();
      await tx.contact.update({
        where: { id_account_id: { id: holder.id, account_id: accountId } },
        data: { phone_id: null },
      });
    }
    return existing.id;
  }

  // The CSV worker already holds the import transaction. Avoid fetching a
  // full contact plus its relations for each row when only counts are needed.
  async createImportBatch(
    accountId: string,
    contacts: NewImportContact[],
    origin: ChangeOrigin,
  ): Promise<void> {
    try {
      await inTransaction(async (tx) => {
        // Grouped rows can combine multiple tag lists. Bound both inserts.
        const size = 100;
        for (let offset = 0; offset < contacts.length; offset += size) {
          const batch = contacts.slice(offset, offset + size);
          const phones = batch.flatMap((item) =>
            item.phone ? [item.phone] : [],
          );
          const phoneIds = new Map<string, string>();
          if (phones.length) {
            await tx.phone.createMany({
              data: phones.map((phone) => ({
                account_id: accountId,
                owner_type: "CONTACT" as const,
                e164: phone.e164,
                country_code: phone.callingCode,
                national_number: phone.nationalNumber,
              })),
              skipDuplicates: true,
            });
            const numbers = await tx.phone.findMany({
              take: phones.length,
              where: {
                account_id: accountId,
                owner_type: "CONTACT",
                e164: { in: phones.map((p) => p.e164) },
              },
              select: { id: true, e164: true },
            });
            for (const phone of numbers) phoneIds.set(phone.e164, phone.id);
            if (phoneIds.size !== phones.length) throw contactPhoneTaken();
            // As in takePhone, only a retired holder gives up the number.
            // A live or concurrent claim fails the unique contact.phone_id.
            await tx.contact.updateMany({
              where: {
                account_id: accountId,
                deleted_at: { not: null },
                phone_id: { in: [...phoneIds.values()] },
              },
              data: { phone_id: null },
            });
          }
          const saved = batch.map((item) => ({ ...item, id: randomUUID() }));
          await tx.contact.createMany({
            data: saved.map((item) => ({
              id: item.id,
              account_id: accountId,
              name: item.name,
              name_source: item.nameSource,
              email: item.email,
              phone_id: item.phone ? phoneIds.get(item.phone.e164)! : null,
              source: "IMPORT" as const,
            })),
          });
          const links = saved.flatMap(({ id, tagIds }) =>
            tagIds.map((tag_id) => ({
              account_id: accountId,
              contact_id: id,
              tag_id,
            })),
          );
          const linkLimit = 5000;
          for (let from = 0; from < links.length; from += linkLimit)
            await tx.contact_tag.createMany({
              data: links.slice(from, from + linkLimit),
              skipDuplicates: true,
            });
          await appendAccountEvents(
            tx,
            saved.map(({ id }) => ({
              accountId,
              contactId: id,
              origin,
              type: "contact.created" as const,
              payload: { source: "IMPORT" as const },
            })),
          );
        }
      });
    } catch (error) {
      throw uniqueConflict(error) ?? mapPrismaError(error);
    }
  }

  async create(data: CreateContactData): Promise<Contact> {
    try {
      return await inTransaction(async (tx) => {
        const phoneId = data.phone
          ? await this.takePhone(tx, data.accountId, null, data.phone)
          : null;
        const { id } = await tx.contact.create({
          data: {
            account_id: data.accountId,
            name: data.name,
            name_source: data.nameSource,
            email: data.email,
            phone_id: phoneId,
            source: data.source,
          },
          select: { id: true },
        });
        await this.addTags(tx, data.accountId, id, data.tagIds);
        if (data.customFields)
          await replaceCustomFields(
            tx,
            { kind: "contact", accountId: data.accountId, id },
            data.customFields,
          );
        await appendAccountEvents(tx, {
          accountId: data.accountId,
          contactId: id,
          origin: data.origin,
          type: "contact.created",
          payload: { source: data.source },
        });
        return this.toEntity(
          await tx.contact.findUniqueOrThrow({ where: { id }, include }),
        );
      });
    } catch (error) {
      throw uniqueConflict(error) ?? mapPrismaError(error);
    }
  }

  private async addTags(
    tx: Prisma.TransactionClient,
    accountId: string,
    contactId: string,
    tagIds: string[],
  ): Promise<void> {
    if (tagIds.length === 0) return;
    await tx.contact_tag.createMany({
      data: tagIds.map((tagId) => ({
        account_id: accountId,
        contact_id: contactId,
        tag_id: tagId,
      })),
      skipDuplicates: true,
    });
  }

  async update(
    accountId: string,
    id: string,
    changes: ContactChanges,
    origin: ChangeOrigin,
  ): Promise<Contact | null> {
    try {
      return await inTransaction(async (tx) => {
        // Locked: a delete cannot land between this read and the write.
        const [current] = await tx.$queryRaw<{ phone_id: string | null }[]>`
          SELECT phone_id FROM contact
          WHERE id = ${id} AND account_id = ${accountId} AND deleted_at IS NULL
          FOR UPDATE`;
        if (!current) return null;
        const read = async () =>
          this.toEntity(
            await tx.contact.findUniqueOrThrow({ where: { id }, include }),
          );
        const before = await read();
        checkImportMatch(before, changes.expectedImport);

        let phoneId: string | null | undefined;
        if (changes.phone !== undefined) {
          phoneId = changes.phone
            ? await this.takePhone(tx, accountId, id, changes.phone)
            : null;
        }
        await tx.contact.update({
          where: { id_account_id: { id, account_id: accountId } },
          data: {
            name: changes.name,
            name_source: changes.nameSource,
            email: changes.email,
            phone_id: phoneId,
            avatar_ref: changes.avatarRef,
          },
        });
        // A number nobody has any more is not kept.
        if (
          phoneId !== undefined &&
          current.phone_id &&
          current.phone_id !== phoneId
        ) {
          await tx.phone.delete({ where: { id: current.phone_id } });
        }
        if (changes.tagIds || changes.removeTagIds?.length) {
          await tx.contact_tag.deleteMany({
            where: {
              account_id: accountId,
              contact_id: id,
              tag: { deleted_at: null },
              tag_id: changes.tagIds
                ? { notIn: changes.tagIds }
                : { in: changes.removeTagIds },
            },
          });
          if (changes.tagIds)
            await this.addTags(tx, accountId, id, changes.tagIds);
        }
        await this.addTags(tx, accountId, id, changes.addTagIds ?? []);
        const after = await read();
        await appendAccountEvents(
          tx,
          contactChangeFacts(before, after).map((fact) => ({
            accountId,
            contactId: id,
            origin,
            ...fact,
          })),
        );
        return after;
      });
    } catch (error) {
      throw uniqueConflict(error) ?? mapPrismaError(error);
    }
  }

  async softDelete(
    accountId: string,
    id: string,
    origin: ChangeOrigin,
  ): Promise<boolean> {
    return (await this.bulkDelete(accountId, [id], origin)) > 0;
  }

  /** The contact, active chats and active deals share a deletion generation.
   * A prior independent deletion keeps its original deadline. */
  async bulkDelete(
    accountId: string,
    ids: string[],
    origin: ChangeOrigin,
  ): Promise<number> {
    try {
      return await inTransaction(async (tx) => {
        // Chats before contacts, each in the order of their ids, as the link
        // and the merges lock them. A cycle with a merge running at the same
        // time is still possible: Postgres detects it and `inTransaction`
        // runs this again.
        await tx.$executeRaw`
          SELECT 1 FROM chat
          WHERE account_id = ${accountId} AND contact_id = ANY(${ids}::text[])
            AND deleted_at IS NULL
          ORDER BY id
          FOR UPDATE`;
        const picked = await tx.$queryRaw<{ id: string }[]>`
          SELECT id FROM contact
          WHERE id = ANY(${ids}::text[]) AND account_id = ${accountId}
            AND deleted_at IS NULL
          ORDER BY id
          FOR UPDATE`;
        if (picked.length === 0) return 0;
        const contactIds = picked.map(({ id }) => id);
        await appendDealsRemoved(tx, accountId, { contactIds }, origin);
        await tx.$executeRaw`
          UPDATE contact SET deleted_at = now(), updated_at = now()
          WHERE account_id = ${accountId} AND id = ANY(${contactIds}::text[])`;
        const chats = await tx.$queryRaw<
          (AssigneeColumns & {
            id: string;
            device_id: string;
            type: DeviceType;
            contact_id: string;
            is_notifier: boolean;
          })[]
        >`
          UPDATE chat SET deleted_at = now(), updated_at = now(),
            deletion_id = (SELECT p.deletion_id FROM contact p
              WHERE p.account_id = chat.account_id AND p.id = chat.contact_id)
          WHERE account_id = ${accountId}
            AND contact_id = ANY(${contactIds}::text[])
            AND deleted_at IS NULL
          RETURNING id, device_id, type::text AS type, contact_id,
                    assignee_user_id, assignee_agent_id,
                    (SELECT d.is_notifier FROM device d WHERE d.id = device_id)
                      AS is_notifier`;
        await appendAccountEvents(
          tx,
          contactIds.map((contactId) => ({
            accountId,
            contactId,
            origin,
            type: "contact.deleted",
            payload: {},
          })),
        );
        await appendAccountEvents(
          tx,
          // The notifier's is no conversation of the account.
          chats
            .filter((chat) => !chat.is_notifier)
            .map((chat) => ({
              accountId,
              type: "chat.deleted",
              chatId: chat.id,
              contactId: chat.contact_id,
              assignee: assigneeTargetOf(chat),
              origin,
              payload: {
                chatId: chat.id,
                channel: chat.type,
                deviceId: chat.device_id,
                isGroup: false,
              },
            })),
        );
        return contactIds.length;
      });
    } catch (error) {
      throw mapPrismaError(error);
    }
  }

  async bulkTag(
    accountId: string,
    ids: string[],
    action: ContactBulkTagAction,
    tagId: string,
    origin: ChangeOrigin,
  ): Promise<number> {
    try {
      return await inTransaction(async (tx) => {
        // PostgreSQL returns only counts. The history uses the exact RETURNING
        // rows, avoiding a large round-trip and per-row JSON work on the API loop.
        const { actor, source, aiActionId, batchId } = origin;
        const remove = action === "removeTag";
        const change = remove
          ? Prisma.sql`
          DELETE FROM contact_tag t USING live,chosen
          WHERE t.account_id=${accountId} AND t.tag_id=chosen.id AND t.contact_id=live.id
          RETURNING t.contact_id`
          : Prisma.sql`
          INSERT INTO contact_tag(account_id,contact_id,tag_id)
          SELECT ${accountId},live.id,chosen.id FROM live CROSS JOIN chosen
          ON CONFLICT(contact_id,tag_id) DO NOTHING RETURNING contact_id`;
        const [result] = await tx.$queryRaw<
          { matched: number; found: boolean }[]
        >(Prisma.sql`
        WITH chosen AS MATERIALIZED (SELECT id,label FROM tag WHERE account_id=${accountId} AND id=${tagId} AND deleted_at IS NULL FOR SHARE),
        live AS MATERIALIZED (SELECT id FROM contact WHERE account_id=${accountId} AND id=ANY(${ids}::text[]) AND deleted_at IS NULL ORDER BY id FOR SHARE),
        changed AS (${change}),
        logged AS (INSERT INTO account_event(id,account_id,type,contact_id,actor_user_id,actor_agent_id,source,ai_action_id,batch_id,correlation_id,payload,occurred_at)
          SELECT gen_random_uuid()::text,${accountId},${remove ? "contact.untagged" : "contact.tagged"},contact_id,
             ${actor?.type === "user" ? actor.userId : null},${actor?.type === "agent" ? actor.agentId : null},${source},${aiActionId ?? null},${batchId ?? null},${correlationId() ?? null},
             jsonb_build_object('tags',jsonb_build_array(to_jsonb(chosen))),timezone('UTC',statement_timestamp())
          FROM changed CROSS JOIN chosen)
        SELECT EXISTS(SELECT 1 FROM chosen) AS found, count(*)::int matched FROM ${remove ? Prisma.sql`changed` : Prisma.sql`live CROSS JOIN chosen`}`);
        if (!result?.found) throw tagNotFound();
        return result.matched;
      });
    } catch (error) {
      throw mapPrismaError(error);
    }
  }
}
