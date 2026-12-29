import {
  createFieldTemplate,
  linkFieldTemplate,
  setCustomFields,
  chatOf,
  pickDevice,
  dealCommand,
} from "./mcp-runtime";
import { container } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import {
  CreateContactUseCase,
  GetContactUseCase,
  UpdateContactUseCase,
} from "@modules/contacts/application/use-case/contacts";
import { BulkOperations } from "@modules/bulk/application/bulk-operations";
import {
  CreateTagUseCase,
  UpdateTagUseCase,
  ListTagsUseCase,
  DeleteTagUseCase,
} from "@modules/contacts/application/use-case/tags";
import {
  GetDealUseCase,
  CreateDealUseCase,
  ClaimDealForAgentUseCase,
  UpdateDealStatusUseCase,
  DeleteDealUseCase,
  AssignDealUseCase,
  AddDealNoteUseCase,
} from "@modules/pipeline/application/use-case/deals";
import {
  GetPipelineUseCase,
  SavePipelineStagesUseCase,
  CreatePipelineUseCase,
} from "@modules/pipeline/application/use-case/pipelines";
import { OpenHandoffUseCase } from "@modules/ai-actions/application/use-case/actions";
import { CreatePipelineGroupUseCase } from "@modules/pipeline/application/use-case/groups";
import {
  GetEmailCampaignUseCase,
  PreviewEmailAudienceUseCase,
  CreateEmailCampaignUseCase,
  StartEmailCampaignUseCase,
  ScheduleEmailCampaignUseCase,
  PauseEmailCampaignUseCase,
  ResumeEmailCampaignUseCase,
  CancelEmailCampaignUseCase,
} from "@modules/email-marketing/application/use-case/campaigns";
import {
  GetEmailTemplateUseCase,
  SendTestEmailTemplateUseCase,
  CreateEmailTemplateUseCase,
  UpdateEmailTemplateUseCase,
  DeleteEmailTemplateUseCase,
} from "@modules/email-marketing/application/use-case/templates";
import {
  GetMarketplaceModelUseCase,
  ApplyMarketplaceModelUseCase,
} from "@modules/marketplace/application/use-case/models";
import {
  CreateScheduledMessageUseCase,
  UpdateScheduledMessageUseCase,
} from "@modules/conversations/application/use-case/scheduled-messages";
import { SyncAccountTemplatesUseCase } from "@modules/whatsapp-official/application/use-case/templates";
import {
  DisconnectDeviceUseCase,
  UpdateDeviceWebhooksUseCase,
} from "@modules/devices/application/use-case/devices";
import { createContactsActions } from "@modules/public-api/application/action/contacts.action";
import { createDealsActions } from "@modules/public-api/application/action/deals.action";
import { createEmailActions } from "@modules/public-api/application/action/email.action";
import { createMarketplaceActions } from "@modules/public-api/application/action/marketplace.action";
import { createScheduledMessagesActions } from "@modules/public-api/application/action/scheduled-messages.action";
import { createChannelsActions } from "@modules/public-api/application/action/channels.action";
// Resolve only the services used by this invocation, after the application is wired.
export const CONTACTS_ACTIONS = createContactsActions({
  setCustomFields,
  createFieldTemplate,
  linkFieldTemplate,
  contactsRepository: () => container.resolve(DI_TOKENS.ContactsRepository),
  tagsRepository: () => container.resolve(DI_TOKENS.TagsRepository),
  createContact: () => container.resolve(CreateContactUseCase),
  getContact: () => container.resolve(GetContactUseCase),
  updateContact: () => container.resolve(UpdateContactUseCase),
  bulkOperations: () => container.resolve(BulkOperations),
  createTag: () => container.resolve(CreateTagUseCase),
  updateTag: () => container.resolve(UpdateTagUseCase),
  listTags: () => container.resolve(ListTagsUseCase),
  deleteTag: () => container.resolve(DeleteTagUseCase),
});
export const DEALS_ACTIONS = createDealsActions({
  dealCommand,
  setCustomFields,
  linkFieldTemplate,
  getDeal: () => container.resolve(GetDealUseCase),
  getPipeline: () => container.resolve(GetPipelineUseCase),
  tagsRepository: () => container.resolve(DI_TOKENS.TagsRepository),
  agentsRepository: () => container.resolve(DI_TOKENS.AgentsRepository),
  getContact: () => container.resolve(GetContactUseCase),
  createDeal: () => container.resolve(CreateDealUseCase),
  claimDealForAgent: () => container.resolve(ClaimDealForAgentUseCase),
  contactsRepository: () => container.resolve(DI_TOKENS.ContactsRepository),
  bulkOperations: () => container.resolve(BulkOperations),
  lostReasonsRepository: () =>
    container.resolve(DI_TOKENS.LostReasonsRepository),
  updateDealStatus: () => container.resolve(UpdateDealStatusUseCase),
  deleteDeal: () => container.resolve(DeleteDealUseCase),
  assignDeal: () => container.resolve(AssignDealUseCase),
  openHandoff: () => container.resolve(OpenHandoffUseCase),
  addDealNote: () => container.resolve(AddDealNoteUseCase),
  savePipelineStages: () => container.resolve(SavePipelineStagesUseCase),
  pipelineGroupsRepository: () =>
    container.resolve(DI_TOKENS.PipelineGroupsRepository),
  createPipeline: () => container.resolve(CreatePipelineUseCase),
  createPipelineGroup: () => container.resolve(CreatePipelineGroupUseCase),
});
export const EMAIL_ACTIONS = createEmailActions({
  getEmailCampaign: () => container.resolve(GetEmailCampaignUseCase),
  getEmailTemplate: () => container.resolve(GetEmailTemplateUseCase),
  listTags: () => container.resolve(ListTagsUseCase),
  previewEmailAudience: () => container.resolve(PreviewEmailAudienceUseCase),
  createEmailCampaign: () => container.resolve(CreateEmailCampaignUseCase),
  startEmailCampaign: () => container.resolve(StartEmailCampaignUseCase),
  scheduleEmailCampaign: () => container.resolve(ScheduleEmailCampaignUseCase),
  pauseEmailCampaign: () => container.resolve(PauseEmailCampaignUseCase),
  resumeEmailCampaign: () => container.resolve(ResumeEmailCampaignUseCase),
  cancelEmailCampaign: () => container.resolve(CancelEmailCampaignUseCase),
  userRepository: () => container.resolve(DI_TOKENS.UserRepository),
  sendTestEmailTemplate: () => container.resolve(SendTestEmailTemplateUseCase),
  createEmailTemplate: () => container.resolve(CreateEmailTemplateUseCase),
  updateEmailTemplate: () => container.resolve(UpdateEmailTemplateUseCase),
  deleteEmailTemplate: () => container.resolve(DeleteEmailTemplateUseCase),
});
export const MARKETPLACE_ACTIONS = createMarketplaceActions({
  getMarketplaceModel: () => container.resolve(GetMarketplaceModelUseCase),
  applyMarketplaceModel: () => container.resolve(ApplyMarketplaceModelUseCase),
});
export const SCHEDULED_MESSAGES_ACTIONS = createScheduledMessagesActions({
  pickDevice,
  chatOf,
  agentsRepository: () => container.resolve(DI_TOKENS.AgentsRepository),
  scheduledMessagesRepository: () =>
    container.resolve(DI_TOKENS.ScheduledMessagesRepository),
  conversationsRepository: () =>
    container.resolve(DI_TOKENS.ConversationsRepository),
  createScheduledMessage: () =>
    container.resolve(CreateScheduledMessageUseCase),
  updateScheduledMessage: () =>
    container.resolve(UpdateScheduledMessageUseCase),
});
export const CHANNELS_ACTIONS = createChannelsActions({
  pickDevice,
  syncAccountTemplates: () => container.resolve(SyncAccountTemplatesUseCase),
  disconnectDevice: () => container.resolve(DisconnectDeviceUseCase),
  updateDeviceWebhooks: () => container.resolve(UpdateDeviceWebhooksUseCase),
});
