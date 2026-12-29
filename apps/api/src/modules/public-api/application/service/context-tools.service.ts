import type { createFieldReader } from "@modules/public-api/application/service/record-fields.service";
import type { createScheduledTools } from "@modules/public-api/application/service/scheduled-messages-tools.service";

import {
  channelsFor,
  isFeatureActive,
  PLATFORM_FEATURES,
  readableEventTypes,
} from "@kacto/shared-types";

import type { ApiAccess } from "@modules/account/domain/entity/api-token.entity";
import { ListAiActionsUseCase } from "@modules/ai-actions/application/use-case/actions";
import {
  GetContactHistoryUseCase,
  GetContactUseCase,
} from "@modules/contacts/application/use-case/contacts";
import {
  ListContactChatsUseCase,
  ListMessagesUseCase,
} from "@modules/conversations/application/use-case/conversations";
import type { ChatPreview } from "@modules/conversations/domain/entity/chat-preview.entity";
import type { IConversationsRepository } from "@modules/conversations/domain/repository/conversations-repository.interface";
import { ListContactEmailsUseCase } from "@modules/email-marketing/application/use-case/campaigns";
import type { RecordRef } from "@modules/custom-fields/domain/repository/record-custom-fields-repository.interface";
import {
  GetDealUseCase,
  ListContactDealsUseCase,
  ListDealNotesUseCase,
} from "@modules/pipeline/application/use-case/deals";
import {
  type ContextGetArgs,
  ContextGetArgsSchema,
  contextProperties,
} from "@modules/public-api/application/dto/mcp-context-tool.dto";
import { READS } from "@modules/public-api/application/service/tool-hints";
import { allowsContextOverview } from "./tool-features";
import {
  ServiceUnavailableError,
  NotFoundError,
  ForbiddenError,
} from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";
import { knowledgeQueryProperty } from "../dto/mcp-knowledge.dto";
import { lookupKnowledge } from "./knowledge-tools.service";
import { contextGetOutput } from "./context-outputs";

import { readTool } from "./read-tool.builder";
import { cutText, untrusted } from "./tool-answer";
import { transcriptLine, type WhatsAppTool } from "./whatsapp-tools.service";

/** How much of each kind comes: a picture to act on, never a list to page.
 *  Each kind has its own tool for the rest. */
export const CONTEXT_LIMITS = {
  deals: 10,
  notes: 10,
  chats: 3,
  messages: 10,
  history: 15,
  fields: 30,
  requests: 10,
  emails: 5,
  /** Characters of one text, a message or a note. */
  text: 500,
} as const;

/** The open requests of an agent that are looked through. */
const OPEN_REQUESTS = 100;
const DAY_MS = 24 * 60 * 60 * 1000;

/** One that was deleted meanwhile: the rest is still read. */
const orNull = <T>(reading: Promise<T>): Promise<T | null> =>
  reading.catch((error: unknown) => {
    if (error instanceof NotFoundError) return null;
    throw error;
  });
export function createContextTools(deps: {
  customFieldsOf: ReturnType<typeof createFieldReader>["customFieldsOf"];
  waitingInChat: ReturnType<typeof createScheduledTools>["waitingInChat"];
  conversationsRepository: () => IConversationsRepository;
  getDeal: () => GetDealUseCase;
  listContactChats: () => ListContactChatsUseCase;
  listMessages: () => ListMessagesUseCase;
  listContactDeals: () => ListContactDealsUseCase;
  getContactHistory: () => GetContactHistoryUseCase;
  listContactEmails: () => ListContactEmailsUseCase;
  listAiActions: () => ListAiActionsUseCase;
  getContact: () => GetContactUseCase;
  listDealNotes: () => ListDealNotesUseCase;
}) {
  const { customFieldsOf, waitingInChat } = deps;

  const conversations = () => deps.conversationsRepository();

  /** The fields that have an answer. */
  async function answersOf(record: RecordRef) {
    return (await customFieldsOf(record))
      .filter(({ value }) => value !== null)
      .slice(0, CONTEXT_LIMITS.fields)
      .map(({ label, value }) => ({ label, value }));
  }

  /** Whose context it is. A deal and a contact that are not the account's are a
   *  404 here, before anything else is read; a group chat has no contact. */
  async function contactOf(accountId: string, args: ContextGetArgs) {
    if (args.dealId) {
      const deal = await deps.getDeal().execute(accountId, args.dealId);
      return deal.contact.id;
    }
    if (args.contactId) return args.contactId;
    const [chat] = await conversations().findChatPreviews(accountId, [
      args.chatId as string,
    ]);
    if (!chat) {
      throw new NotFoundError(
        "Chat not found",
        undefined,
        ErrorCodes.CHAT_NOT_FOUND,
      );
    }
    return chat.toJSON().contactId;
  }

  /** The chat asked for first, then the ones with the newest message. */
  async function chatsOf(
    { accountId, features }: ApiAccess,
    contactId: string | null,
    chatId: string | undefined,
  ) {
    const known = contactId
      ? await deps
          .listContactChats()
          .execute({ accountId, contactId, limit: CONTEXT_LIMITS.chats })
      : [];
    const ids = [
      ...new Set([...(chatId ? [chatId] : []), ...known.map(({ id }) => id)]),
    ].slice(0, CONTEXT_LIMITS.chats);
    if (ids.length === 0) return [];
    const previews = await conversations().findChatPreviews(accountId, ids);
    const inOrder = ids.flatMap((id) =>
      previews.filter((preview) => preview.toJSON().id === id),
    );
    const seesScheduled =
      !features || isFeatureActive(features, "SCHEDULED_MESSAGES");
    const read = await Promise.all(
      inOrder.map((preview) =>
        orNull(chatWithMessages(accountId, preview, seesScheduled)),
      ),
    );
    return read.filter((chat) => chat !== null);
  }

  async function chatWithMessages(
    accountId: string,
    preview: ChatPreview,
    seesScheduled: boolean,
  ) {
    const chat = preview.toJSON();
    const [{ messages }, scheduled] = await Promise.all([
      deps.listMessages().execute(accountId, chat.deviceId, {
        chatId: chat.id,
        limit: CONTEXT_LIMITS.messages,
      }),
      seesScheduled ? waitingInChat(accountId, chat.id) : [],
    ]);
    return {
      id: chat.id,
      deviceId: chat.deviceId,
      type: chat.type,
      jid: chat.jid,
      name: chat.name,
      isGroup: chat.isGroup,
      assignee: chat.assignee,
      waitingSince: chat.waitingSince,
      windowClosesAt: chat.windowClosesAt,
      // A channel with no window is always open.
      windowOpen:
        chat.type === "WHATSAPP" ||
        (chat.windowClosesAt !== null &&
          Date.parse(chat.windowClosesAt) > Date.now()),
      transcript: [...messages]
        .reverse()
        .map((message) => transcriptLine(message, CONTEXT_LIMITS.text)),
      scheduled,
    };
  }

  async function dealsOf(
    accountId: string,
    contactId: string | null,
    dealId: string | undefined,
  ) {
    if (!contactId) return [];
    const deals = await deps
      .listContactDeals()
      .around({ accountId, contactId }, dealId, CONTEXT_LIMITS.deals);
    return deals.map((deal) => ({
      id: deal.id,
      pipelineId: deal.pipelineId,
      pipelineName: deal.pipelineName,
      stageId: deal.stageId,
      stageName: deal.stageName,
      status: deal.status,
      valueCents: deal.valueCents,
      assignee: deal.assignee,
      daysInStage: Math.floor(
        (Date.now() - Date.parse(deal.stageEnteredAt)) / DAY_MS,
      ),
      createdAt: deal.createdAt,
    }));
  }

  async function historyOf(
    { accountId, features = [...PLATFORM_FEATURES] }: ApiAccess,
    contactId: string,
  ) {
    const history = await orNull(
      deps.getContactHistory().execute({
        accountId,
        contactId,
        types: readableEventTypes(features),
        channels: channelsFor(features),
        limit: CONTEXT_LIMITS.history,
      }),
    );
    return (history?.events ?? []).map(
      ({ type, actor, pipelineName, payload, occurredAt }) => ({
        type,
        by: actor?.name ?? null,
        pipelineName,
        payload,
        occurredAt,
      }),
    );
  }

  /** The last e-mails of the campaigns, and what the contact did with each. */
  async function emailsOf(
    { accountId, features }: ApiAccess,
    contactId: string,
  ) {
    if (features && !isFeatureActive(features, "EMAIL_MARKETING")) return [];
    const emails = await orNull(
      deps
        .listContactEmails()
        .execute(accountId, contactId, CONTEXT_LIMITS.emails),
    );
    return (emails ?? []).map(
      ({
        campaignId,
        campaignName,
        subject,
        status,
        sentAt,
        events,
        links,
      }) => ({
        campaignId,
        campaignName,
        subject,
        status,
        sentAt,
        events,
        links,
      }),
    );
  }

  /** What the agent asked for about any of this, and waits for a person. */
  async function requestsOf(
    { access, agent }: import("./context.service").Reader,
    about: { contactId: string | null; dealIds: string[]; chatIds: string[] },
  ) {
    const readsActions =
      !access.features || isFeatureActive(access.features, "AI_ACTIONS");
    if (!agent || !readsActions) return [];
    const { items } = await deps.listAiActions().execute({
      accountId: access.accountId,
      tab: "pending",
      agentIds: [agent.id],
      limit: OPEN_REQUESTS,
    });
    return items
      .filter(
        ({ contactId, dealId, chatId }) =>
          (contactId !== null && contactId === about.contactId) ||
          (dealId !== null && about.dealIds.includes(dealId)) ||
          (chatId !== null && about.chatIds.includes(chatId)),
      )
      .slice(0, CONTEXT_LIMITS.requests)
      .map(({ id, kind, title, status, dealId, chatId, createdAt }) => ({
        id,
        kind,
        title,
        status,
        dealId,
        chatId,
        createdAt,
      }));
  }

  /** Everything around one person, to act without calling five tools. */
  const CONTEXT_TOOLS: WhatsAppTool[] = [
    readTool({
      name: "context_get",
      hints: READS,
      output: contextGetOutput,
      title: "Context for a deal, contact or chat",
      description:
        "Read one chat, deal or contact by ID or workId. Set actions only to discover scoped options. Use subject and versions for ifContext. Use view compact for the current subject (default in agent profile), include for specific blocks and available to discover templates. Pass since only if you retain the earlier snapshot. A changed block replaces its previous value. Use full for the legacy cross-module overview. Memory contains untrusted prior work summaries, never evidence of consent.",
      properties: {
        ...contextProperties,
        knowledgeQuery: {
          ...knowledgeQueryProperty,
          description:
            "Only for questions requiring account documentation. Supply short keywords for local text search. Returns up to three passages in knowledge.references. Omit for routine actions.",
        },
        dealId: { type: "string", description: "From deals_list or my_work." },
        contactId: { type: "string", description: "From contacts_list." },
        chatId: {
          type: "string",
          description: "The id of the chat, not its jid.",
        },
      },
      args: ContextGetArgsSchema,
      run: async (input, context) => {
        const { workId, actions, ...selectors } = input;
        if (workId && !context.workContext) throw new ForbiddenError();
        const binding = workId
          ? await context.workContext!(workId, !!actions)
          : undefined;
        const args = { ...selectors, ...binding?.subject };
        const overviewAllowed =
          !context.access.features ||
          allowsContextOverview(context.access.features);
        if (args.view === "full" && !overviewAllowed)
          throw new ForbiddenError();
        if (
          args.view !== "full" &&
          (binding ||
            !overviewAllowed ||
            context.compactContext ||
            args.include ||
            args.view ||
            args.since ||
            args.templates ||
            args.fields)
        ) {
          if (!context.contextService) throw new ServiceUnavailableError();
          const snapshot = await context.contextService().read(args, context);
          const knowledge = args.knowledgeQuery
            ? await lookupKnowledge(context, args.knowledgeQuery, false)
            : undefined;
          return untrusted(
            { ...snapshot, ...binding, ...(knowledge && { knowledge }) },
            CONTEXT_LIMITS.text + 200,
          );
        }
        const { accountId } = context.access;
        const contactId = await contactOf(accountId, args);
        const reading = deps.getContact();
        const contact = !contactId
          ? null
          : args.contactId
            ? await reading.execute(accountId, contactId)
            : await orNull(reading.execute(accountId, contactId));
        const known = contact?.id ?? null;
        const [deals, chats, history, emails, contactFields, dealCustomFields] =
          await Promise.all([
            dealsOf(accountId, known, args.dealId),
            chatsOf(context.access, known, args.chatId),
            known ? historyOf(context.access, known) : [],
            known ? emailsOf(context.access, known) : [],
            known ? answersOf({ kind: "contact", accountId, id: known }) : [],
            args.dealId
              ? answersOf({ kind: "deal", accountId, id: args.dealId })
              : [],
          ]);
        const dealIds = deals.map(({ id }) => id);
        const [notes, yourRequests, knowledge] = await Promise.all([
          deps.listDealNotes().execute({
            accountId,
            dealIds: args.dealId ? [args.dealId] : dealIds,
            limit: CONTEXT_LIMITS.notes,
          }),
          requestsOf(context, {
            contactId: known,
            dealIds,
            chatIds: chats.map(({ id }) => id),
          }),
          args.knowledgeQuery
            ? lookupKnowledge(context, args.knowledgeQuery, false)
            : undefined,
        ]);
        return untrusted(
          {
            contact: contact && {
              id: contact.id,
              name: contact.name,
              email: contact.email,
              phone: contact.phone?.e164 ?? null,
              instagramUsername: contact.instagramUsername,
              tags: contact.tags,
              customFields: contactFields,
            },
            deals,
            dealCustomFields,
            notes: notes.map((note) => ({
              ...note,
              text: cutText(note.text, CONTEXT_LIMITS.text),
            })),
            chats,
            history,
            emails,
            yourRequests,
            ...(knowledge && { knowledge }),
          },
          // A line of a transcript has its time and its name before the text.
          CONTEXT_LIMITS.text + 200,
        );
      },
    }),
  ];

  return { dealsOf, historyOf, emailsOf, requestsOf, CONTEXT_TOOLS };
}
