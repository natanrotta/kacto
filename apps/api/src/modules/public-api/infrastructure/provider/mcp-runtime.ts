import { container } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import {
  GetRecordCustomFieldsUseCase,
  SaveCustomFieldValuesUseCase,
} from "@modules/custom-fields/application/use-case/records";
import { ListDevicesUseCase } from "@modules/devices/application/use-case/devices";
import { ReadMediaUseCase } from "@modules/conversations/application/use-case/media";
import {
  ListMessagesUseCase,
  SearchMessagesUseCase,
  ListContactChatsUseCase,
  ClaimChatForAgentUseCase,
  AssignChatUseCase,
} from "@modules/conversations/application/use-case/conversations";
import { ListInboxUseCase } from "@modules/conversations/application/use-case/inbox";
import { ChannelRegistry } from "@modules/conversations/application/service/channel-registry.service";
import {
  GetContactUseCase,
  GetContactHistoryUseCase,
} from "@modules/contacts/application/use-case/contacts";
import {
  ListContactDealsUseCase,
  GetDealUseCase,
  ListDealNotesUseCase,
} from "@modules/pipeline/application/use-case/deals";
import { GetDeviceUpdatesUseCase } from "@modules/events/application/use-case/events";
import {
  ListWaitingChatsUseCase,
  DismissWaitingChatUseCase,
} from "@modules/replies/application/use-case/replies";
import {
  GetSentMessageUseCase,
  SendChannelMessageUseCase,
  MarkChannelChatReadUseCase,
  DeleteMessageUseCase,
} from "@modules/conversations/application/use-case/channel-messages";
import {
  ListInstagramInteractionsUseCase,
  ListInstagramRepliesUseCase,
  GetInstagramInteractionUseCase,
  ReplyInstagramInteractionUseCase,
} from "@modules/instagram/application/use-case/interactions";
import { CancelScheduledMessageUseCase } from "@modules/conversations/application/use-case/scheduled-messages";
import { ListContactEmailsUseCase } from "@modules/email-marketing/application/use-case/campaigns";
import {
  ListAiActionsUseCase,
  OpenHandoffUseCase,
  FindWorkCallUseCase,
  RunAgentActionUseCase,
} from "@modules/ai-actions/application/use-case/actions";
import {
  CreateCustomFieldTemplateUseCase,
  GetCustomFieldTemplateUseCase,
} from "@modules/custom-fields/application/use-case/templates";
import { BulkOperations } from "@modules/bulk/application/bulk-operations";
import { ListAccountTemplatesUseCase } from "@modules/whatsapp-official/application/use-case/templates";
import { AccountLanguageService } from "@modules/public-api/application/service/account-language.service";
import { DealCommand } from "@modules/pipeline/application/service/deal-command";
import { createFieldReader } from "@modules/public-api/application/service/record-fields.service";
import { createWhatsAppTools } from "@modules/public-api/application/service/whatsapp-tools.service";
import { createScheduledTools } from "@modules/public-api/application/service/scheduled-messages-tools.service";
import { createContextTools } from "@modules/public-api/application/service/context-tools.service";
import { createFieldActions } from "@modules/public-api/application/action/custom-fields.action";
import { createFieldValueActions } from "@modules/public-api/application/action/custom-field-values.action";
import { createConversationActions } from "@modules/public-api/application/action/conversations.action";
import { createActionRuntime } from "@modules/public-api/application/action/agent-action";

export const dealCommand = () => container.resolve(DealCommand);
export const { customFieldsOf } = createFieldReader({
  getRecordCustomFields: () => container.resolve(GetRecordCustomFieldsUseCase),
});
export const { reachableDevices, pickDevice, WHATSAPP_TOOLS } =
  createWhatsAppTools({
    listDevices: () => container.resolve(ListDevicesUseCase),
    readMedia: () => container.resolve(ReadMediaUseCase),
    listMessages: () => container.resolve(ListMessagesUseCase),
    listInbox: () => container.resolve(ListInboxUseCase),
    conversationsRepository: () =>
      container.resolve(DI_TOKENS.ConversationsRepository),
    channelRegistry: () => container.resolve(ChannelRegistry),
    getContact: () => container.resolve(GetContactUseCase),
    listContactDeals: () => container.resolve(ListContactDealsUseCase),
    searchMessages: () => container.resolve(SearchMessagesUseCase),
    getDeviceUpdates: () => container.resolve(GetDeviceUpdatesUseCase),
    listWaitingChats: () => container.resolve(ListWaitingChatsUseCase),
    getSentMessage: () => container.resolve(GetSentMessageUseCase),
    listInstagramReplies: () => container.resolve(ListInstagramRepliesUseCase),
    listInstagramInteractions: () =>
      container.resolve(ListInstagramInteractionsUseCase),
  });
export const { waitingInChat, waitingOf, SCHEDULED_MESSAGES_TOOLS } =
  createScheduledTools({
    pickDevice,
    scheduledMessagesRepository: () =>
      container.resolve(DI_TOKENS.ScheduledMessagesRepository),
    conversationsRepository: () =>
      container.resolve(DI_TOKENS.ConversationsRepository),
    channelRegistry: () => container.resolve(ChannelRegistry),
    cancelScheduledMessage: () =>
      container.resolve(CancelScheduledMessageUseCase),
  });
export const { dealsOf, historyOf, emailsOf, requestsOf, CONTEXT_TOOLS } =
  createContextTools({
    customFieldsOf,
    waitingInChat,
    conversationsRepository: () =>
      container.resolve(DI_TOKENS.ConversationsRepository),
    getDeal: () => container.resolve(GetDealUseCase),
    listContactChats: () => container.resolve(ListContactChatsUseCase),
    listMessages: () => container.resolve(ListMessagesUseCase),
    listContactDeals: () => container.resolve(ListContactDealsUseCase),
    getContactHistory: () => container.resolve(GetContactHistoryUseCase),
    listContactEmails: () => container.resolve(ListContactEmailsUseCase),
    listAiActions: () => container.resolve(ListAiActionsUseCase),
    getContact: () => container.resolve(GetContactUseCase),
    listDealNotes: () => container.resolve(ListDealNotesUseCase),
  });
export const { createFieldTemplate, linkFieldTemplate } = createFieldActions({
  createCustomFieldTemplate: () =>
    container.resolve(CreateCustomFieldTemplateUseCase),
  getCustomFieldTemplate: () =>
    container.resolve(GetCustomFieldTemplateUseCase),
  contactsRepository: () => container.resolve(DI_TOKENS.ContactsRepository),
  getDeal: () => container.resolve(GetDealUseCase),
  bulkOperations: () => container.resolve(BulkOperations),
});
export const { setCustomFields } = createFieldValueActions({
  customFieldsOf,
  getContact: () => container.resolve(GetContactUseCase),
  getDeal: () => container.resolve(GetDealUseCase),
  getRecordCustomFields: () => container.resolve(GetRecordCustomFieldsUseCase),
  saveCustomFieldValues: () => container.resolve(SaveCustomFieldValuesUseCase),
});
export const { chatOf, CONVERSATIONS_ACTIONS } = createConversationActions({
  pickDevice,
  conversationsRepository: () =>
    container.resolve(DI_TOKENS.ConversationsRepository),
  channelRegistry: () => container.resolve(ChannelRegistry),
  listAccountTemplates: () => container.resolve(ListAccountTemplatesUseCase),
  sendChannelMessage: () => container.resolve(SendChannelMessageUseCase),
  claimChatForAgent: () => container.resolve(ClaimChatForAgentUseCase),
  loggerProvider: () => container.resolve(DI_TOKENS.LoggerProvider),
  markChannelChatRead: () => container.resolve(MarkChannelChatReadUseCase),
  dismissWaitingChat: () => container.resolve(DismissWaitingChatUseCase),
  getInstagramInteraction: () =>
    container.resolve(GetInstagramInteractionUseCase),
  replyInstagramInteraction: () =>
    container.resolve(ReplyInstagramInteractionUseCase),
  deleteMessage: () => container.resolve(DeleteMessageUseCase),
  agentsRepository: () => container.resolve(DI_TOKENS.AgentsRepository),
  assignChat: () => container.resolve(AssignChatUseCase),
  openHandoff: () => container.resolve(OpenHandoffUseCase),
});
export const { toTool, runApprovedAction } = createActionRuntime({
  dealCommand,
  accountLanguageService: () => container.resolve(AccountLanguageService),
  findWorkCall: () => container.resolve(FindWorkCallUseCase),
  runAgentAction: () => container.resolve(RunAgentActionUseCase),
});
export const contextReaders = {
  waitingInChat,
  historyOf,
  requestsOf,
  dealsOf,
  emailsOf,
};
