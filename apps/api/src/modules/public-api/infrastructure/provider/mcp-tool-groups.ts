import { waitingOf, reachableDevices, customFieldsOf } from "./mcp-runtime";
import { container } from "tsyringe";
import { DI_TOKENS } from "@core/container/tokens";
import {
  ReadAgentWorkUseCase,
  TakeNextWorkUseCase,
  FinishAgentWorkUseCase,
  ListAgentWorksUseCase,
  GetAgentWorkReportUseCase,
} from "@modules/ai-actions/application/use-case/works";
import { DescribeAgentsUseCase } from "@modules/ai-actions/application/use-case/agents";
import {
  GetAiActionUseCase,
  ListAiActionsUseCase,
  CancelAiActionUseCase,
} from "@modules/ai-actions/application/use-case/actions";
import {
  ListContactDealsUseCase,
  ListDealNotesUseCase,
  GetDealHistoryUseCase,
  SearchDealsUseCase,
  GetDealUseCase,
} from "@modules/pipeline/application/use-case/deals";
import { ListContactChatsUseCase } from "@modules/conversations/application/use-case/conversations";
import {
  GetContactUseCase,
  ListContactsUseCase,
  GetContactHistoryUseCase,
} from "@modules/contacts/application/use-case/contacts";
import { ListTagsUseCase } from "@modules/contacts/application/use-case/tags";
import { BulkOperations } from "@modules/bulk/application/bulk-operations";
import { ListCustomFieldTemplatesUseCase } from "@modules/custom-fields/application/use-case/templates";
import { ListPipelineGroupsUseCase } from "@modules/pipeline/application/use-case/groups";
import { GetPipelineUseCase } from "@modules/pipeline/application/use-case/pipelines";
import { ListLostReasonsUseCase } from "@modules/pipeline/application/use-case/lost-reasons";
import {
  ListMarketplaceModelsUseCase,
  GetMarketplaceModelUseCase,
} from "@modules/marketplace/application/use-case/models";
import { GetPipelineAnalyticsUseCase } from "@modules/pipeline/application/use-case/reports/get-pipeline-analytics.use-case";
import {
  GetResponseTimeReportUseCase,
  GetUnansweredReportUseCase,
  GetDeviceActivityReportUseCase,
} from "@modules/conversations/application/use-case/reports";
import { GetPipelineReportUseCase } from "@modules/pipeline/application/use-case/reports";
import { GetEmailCampaignsReportUseCase } from "@modules/email-marketing/application/use-case/reports";
import { ListAccountTemplatesUseCase } from "@modules/whatsapp-official/application/use-case/templates";
import { ListDeviceGroupsUseCase } from "@modules/devices/application/use-case/devices";
import {
  ListEmailCampaignsUseCase,
  GetEmailCampaignUseCase,
  GetEmailQuotaUseCase,
  ListEmailCampaignRecipientsUseCase,
} from "@modules/email-marketing/application/use-case/campaigns";
import { ListEmailTemplatesUseCase } from "@modules/email-marketing/application/use-case/templates";
import { createAgentsTools } from "@modules/public-api/application/service/agents-tools.service";
import { createContactsTools } from "@modules/public-api/application/service/contacts-tools.service";
import { createCustomFieldsTools } from "@modules/public-api/application/service/custom-fields-tools.service";
import { createDealsTools } from "@modules/public-api/application/service/deals-tools.service";
import { createEventsTools } from "@modules/public-api/application/service/events-tools.service";
import { createMarketplaceTools } from "@modules/public-api/application/service/marketplace-tools.service";
import { createReportsTools } from "@modules/public-api/application/service/reports-tools.service";
import { createChannelsTools } from "@modules/public-api/application/service/channels-tools.service";
import { createEmailTools } from "@modules/public-api/application/service/email-tools.service";
// Resolve only the services used by this invocation, after the application is wired.
export const AGENTS_TOOLS = createAgentsTools({
  waitingOf,
  conversationsRepository: () =>
    container.resolve(DI_TOKENS.ConversationsRepository),
  dealsRepository: () => container.resolve(DI_TOKENS.DealsRepository),
  agentWorksRepository: () => container.resolve(DI_TOKENS.AgentWorksRepository),
  readAgentWork: () => container.resolve(ReadAgentWorkUseCase),
  describeAgents: () => container.resolve(DescribeAgentsUseCase),
  getAiAction: () => container.resolve(GetAiActionUseCase),
  listAiActions: () => container.resolve(ListAiActionsUseCase),
  cancelAiAction: () => container.resolve(CancelAiActionUseCase),
  takeNextWork: () => container.resolve(TakeNextWorkUseCase),
  finishAgentWork: () => container.resolve(FinishAgentWorkUseCase),
  listAgentWorks: () => container.resolve(ListAgentWorksUseCase),
});
export const CONTACTS_TOOLS = createContactsTools({
  customFieldsOf,
  listContactDeals: () => container.resolve(ListContactDealsUseCase),
  listContactChats: () => container.resolve(ListContactChatsUseCase),
  getContact: () => container.resolve(GetContactUseCase),
  listContacts: () => container.resolve(ListContactsUseCase),
  getContactHistory: () => container.resolve(GetContactHistoryUseCase),
  listTags: () => container.resolve(ListTagsUseCase),
});
export const CUSTOM_FIELDS_TOOLS = createCustomFieldsTools({
  bulkOperations: () => container.resolve(BulkOperations),
  listCustomFieldTemplates: () =>
    container.resolve(ListCustomFieldTemplatesUseCase),
});
export const DEALS_TOOLS = createDealsTools({
  customFieldsOf,
  listDealNotes: () => container.resolve(ListDealNotesUseCase),
  getDealHistory: () => container.resolve(GetDealHistoryUseCase),
  listPipelineGroups: () => container.resolve(ListPipelineGroupsUseCase),
  getPipeline: () => container.resolve(GetPipelineUseCase),
  searchDeals: () => container.resolve(SearchDealsUseCase),
  getDeal: () => container.resolve(GetDealUseCase),
  listContactChats: () => container.resolve(ListContactChatsUseCase),
  listLostReasons: () => container.resolve(ListLostReasonsUseCase),
});
export const EVENTS_TOOLS = createEventsTools({
  accountEventFeedRepository: () =>
    container.resolve(DI_TOKENS.AccountEventFeedRepository),
});
export const MARKETPLACE_TOOLS = createMarketplaceTools({
  listMarketplaceModels: () => container.resolve(ListMarketplaceModelsUseCase),
  getMarketplaceModel: () => container.resolve(GetMarketplaceModelUseCase),
});
export const REPORTS_TOOLS = createReportsTools({
  getPipelineAnalytics: () => container.resolve(GetPipelineAnalyticsUseCase),
  getAgentWorkReport: () => container.resolve(GetAgentWorkReportUseCase),
  getResponseTimeReport: () => container.resolve(GetResponseTimeReportUseCase),
  getUnansweredReport: () => container.resolve(GetUnansweredReportUseCase),
  getPipelineReport: () => container.resolve(GetPipelineReportUseCase),
  getEmailCampaignsReport: () =>
    container.resolve(GetEmailCampaignsReportUseCase),
  getDeviceActivityReport: () =>
    container.resolve(GetDeviceActivityReportUseCase),
});
export const CHANNELS_TOOLS = createChannelsTools({
  reachableDevices,
  listPipelineGroups: () => container.resolve(ListPipelineGroupsUseCase),
  getPipeline: () => container.resolve(GetPipelineUseCase),
  listTags: () => container.resolve(ListTagsUseCase),
  listAccountTemplates: () => container.resolve(ListAccountTemplatesUseCase),
  describeAgents: () => container.resolve(DescribeAgentsUseCase),
  listDeviceGroups: () => container.resolve(ListDeviceGroupsUseCase),
});
export const EMAIL_TOOLS = createEmailTools({
  listEmailCampaigns: () => container.resolve(ListEmailCampaignsUseCase),
  getEmailCampaign: () => container.resolve(GetEmailCampaignUseCase),
  getEmailQuota: () => container.resolve(GetEmailQuotaUseCase),
  listEmailCampaignRecipients: () =>
    container.resolve(ListEmailCampaignRecipientsUseCase),
  listEmailTemplates: () => container.resolve(ListEmailTemplatesUseCase),
});
