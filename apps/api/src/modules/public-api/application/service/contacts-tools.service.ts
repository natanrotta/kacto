import type { createFieldReader } from "@modules/public-api/application/service/record-fields.service";
import {
  contactsGetOutput,
  dealsHistoryOutput,
  contactChatsPageOutput,
  contactDealsPageOutput,
  contactsListOutput,
  tagsListOutput,
} from "./crm-outputs";
import { READS } from "@modules/public-api/application/service/tool-hints";

import { cursorTool } from "./cursor-tool";
import { z } from "zod";
import {
  CONTACT_EMAIL_FILTERS,
  channelsFor,
  type PlatformFeature,
  PLATFORM_FEATURES,
  TAG_MATCHES,
} from "@kacto/shared-types";
import { PublicListContactsDTOSchema } from "@modules/contacts/application/dto/contact.dto";
import {
  GetContactUseCase,
  GetContactHistoryUseCase,
  ListContactsUseCase,
} from "@modules/contacts/application/use-case/contacts";
import { ListTagsUseCase } from "@modules/contacts/application/use-case/tags";
import { ListContactChatsUseCase } from "@modules/conversations/application/use-case/conversations";
import { ListContactDealsUseCase } from "@modules/pipeline/application/use-case/deals";
import { ContactsGetArgsSchema } from "@modules/public-api/application/dto/mcp-crm-tool.dto";
import {
  contactInput,
  visibleTags,
  visibleContactTags,
} from "@modules/contacts/domain/value-object/contact-access";
import { EventReader } from "@modules/activity/domain/value-object/event-reader";
import { ContactDealsQuery } from "@modules/pipeline/application/dto/deal.dto";
import { allowsTool } from "./tool-features";

import { readTool } from "./read-tool.builder";
import { wholeUntrusted, untrustedPage } from "./tool-answer";
import type { WhatsAppTool } from "./whatsapp-tools.service";

/** The chats and the deals `contacts_get` brings along, of each. */
const RELATED = 20;
export function createContactsTools(deps: {
  listContactDeals: () => ListContactDealsUseCase;
  listContactChats: () => ListContactChatsUseCase;
  getContact: () => GetContactUseCase;
  listContacts: () => ListContactsUseCase;
  getContactHistory: () => GetContactHistoryUseCase;
  listTags: () => ListTagsUseCase;
  customFieldsOf: ReturnType<typeof createFieldReader>["customFieldsOf"];
}) {
  const { customFieldsOf } = deps;

  const contactDeals = () => deps.listContactDeals();
  const contactChats = () => deps.listContactChats();
  const contactPageArgs = ContactsGetArgsSchema.extend({
    cursor: z.string().min(1).max(512).optional(),
    limit: z.number().int().min(1).max(50).default(20),
  });
  const contactPageFields = {
    contactId: { type: "string", format: "uuid" },
    cursor: { type: "string", description: "nextCursor from the same list." },
    limit: { type: "integer", minimum: 1, maximum: 50, default: 20 },
  };

  /** The contact first: one that is not the account's has no chats or deals
   *  to look for. */
  async function contactWithWork(
    accountId: string,
    contactId: string,
    features?: readonly PlatformFeature[],
  ) {
    const contact = await deps.getContact().execute(accountId, contactId);
    const [chats, deals, customFields] = await Promise.all([
      !features || allowsTool(features, "chats_list", true)
        ? contactChats().execute({
            accountId,
            contactId,
            limit: RELATED,
            types: features && channelsFor(features),
          })
        : undefined,
      !features || allowsTool(features, "deals_list", true)
        ? contactDeals().execute({ accountId, contactId, limit: RELATED })
        : undefined,
      customFieldsOf({ kind: "contact", accountId, id: contactId }),
    ]);
    const visible = visibleContactTags(contact, features && { features });
    return wholeUntrusted({ contact: visible, customFields, chats, deals });
  }

  /**
   * The account's contacts, for an agent to read. They belong to the account,
   * not to the token's device. What changes them is an action
   * (`action/contacts.action.ts`): it goes through the agent's policy.
   */
  const CONTACTS_TOOLS: WhatsAppTool[] = [
    readTool({
      name: "contacts_list",
      hints: READS,
      output: contactsListOutput,
      title: "List contacts",
      description:
        "Lists the account's contacts, newest first, with their tags and the total that match. Search finds part of a name, an email or a phone. Pass nextCursor back as cursor for the next page.",
      properties: {
        search: { type: "string" },
        tagIds: {
          type: "array",
          items: { type: "string" },
          description: "Tag ids, from tags_list.",
        },
        tagMatch: {
          type: "string",
          enum: [...TAG_MATCHES],
          description: "any (default): one of the tags; all: every one.",
        },
        email: { type: "string", enum: [...CONTACT_EMAIL_FILTERS] },
        createdFrom: {
          type: "string",
          description: "Created from this instant on: ISO 8601 with offset.",
        },
        createdTo: {
          type: "string",
          description: "Created up to this instant: ISO 8601 with offset.",
        },
        campaigns: {
          type: "object",
          description:
            "E-mail campaigns: a recipient of every one of participated and of none of notParticipated, who opened every one of opened and clicked in every one of clicked.",
          properties: {
            participated: { type: "array", items: { type: "string" } },
            notParticipated: { type: "array", items: { type: "string" } },
            opened: { type: "array", items: { type: "string" } },
            clicked: { type: "array", items: { type: "string" } },
          },
          additionalProperties: false,
        },
        cursor: { type: "string" },
        limit: { type: "integer", minimum: 1, maximum: 100 },
      },
      args: PublicListContactsDTOSchema,
      run: async (args, { access }) => {
        const reader = access.features && { features: access.features };
        const page = await deps.listContacts().execute({
          ...contactInput(args, reader),
          accountId: access.accountId,
        });
        return wholeUntrusted({
          ...page,
          contacts: visibleTags(page.contacts, reader),
        });
      },
    }),

    readTool({
      name: "contacts_get",
      hints: READS,
      output: contactsGetOutput,
      title: "Get a contact",
      description: `One contact of the account by its id: name, email, phone, Instagram username and tags; its custom fields with their answers (contacts_set_fields writes them); its chats (id, device, last message time, assignee), the one with the newest message first; and its deals in every pipeline (id, pipeline, stage, status, assignee), the newest first. ${RELATED} of each at most. Use contacts_chats, contacts_deals and contacts_history to page through available records. Chats and deals are omitted when the corresponding list is unavailable.`,
      properties: {
        contactId: { type: "string", description: "From contacts_list." },
      },
      required: ["contactId"],
      args: ContactsGetArgsSchema,
      run: async ({ contactId }, { access }) =>
        contactWithWork(access.accountId, contactId, access.features),
    }),

    readTool({
      name: "contacts_chats",
      title: "Chats linked to a contact",
      hints: READS,
      output: contactChatsPageOutput,
      description:
        "All visible chats linked to a contact, newest activity first, empty chats last. Use jid for WhatsApp QR or id for official WhatsApp and Instagram, together with deviceId. Follow nextCursor until null.",
      properties: contactPageFields,
      required: ["contactId"],
      args: contactPageArgs,
      run: async (args, { access }) =>
        wholeUntrusted(
          await contactChats().page({
            ...args,
            accountId: access.accountId,
            types: access.features && channelsFor(access.features),
          }),
        ),
    }),
    readTool({
      name: "contacts_deals",
      title: "Deals linked to a contact",
      hints: READS,
      output: contactDealsPageOutput,
      description:
        "Deals for a contact across pipelines, newest first. Pass nextCursor as cursor until null.",
      properties: contactPageFields,
      required: ["contactId"],
      args: contactPageArgs,
      run: async ({ cursor, ...args }, { access }) => {
        const before = ContactDealsQuery.parse({ cursor }).cursor;
        return wholeUntrusted(
          await contactDeals().page({
            ...args,
            accountId: access.accountId,
            ...(before && { before }),
          }),
        );
      },
    }),
    readTool({
      name: "contacts_history",
      title: "Contact history",
      hints: READS,
      output: dealsHistoryOutput,
      description:
        "Visible events for the contact and merged contacts, newest first. Includes CRM and chat events allowed by this connection. Pass nextCursor as cursor until null.",
      properties: contactPageFields,
      required: ["contactId"],
      args: contactPageArgs,
      run: async ({ cursor, ...args }, { access }) => {
        const reader = new EventReader(access.features ?? PLATFORM_FEATURES);
        const history = await deps.getContactHistory().execute({
          ...args,
          accountId: access.accountId,
          types: reader.types,
          channels: reader.channels,
          page: { cursor },
        });
        return wholeUntrusted({
          ...history,
          nextCursor: history.nextCursor ?? null,
        });
      },
    }),
    readTool({
      name: "tags_list",
      hints: READS,
      output: tagsListOutput,
      title: "List tags",
      description:
        "Lists tags with their live contact counts. Pass meta.nextCursor as cursor until null.",
      ...cursorTool,
      run: async (query, { access }) => {
        const { items, meta } = await deps
          .listTags()
          .execute(access.accountId, undefined, query);
        return untrustedPage(items, meta);
      },
    }),
  ];

  return CONTACTS_TOOLS;
}
