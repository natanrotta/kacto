import {
  devicesStatsOutput,
  reportsEmailCampaignsOutput,
  reportsPipelineOutput,
  reportsConversionOutput,
  reportsStageTimeOutput,
  reportsAgentWorkOutput,
  reportsTeamOutput,
  reportsResponseTimeOutput,
  reportsUnansweredOutput,
} from "./report-outputs";
import { READS } from "@modules/public-api/application/service/tool-hints";
import { GetAgentWorkReportUseCase } from "@modules/ai-actions/application/use-case/works";
import { ForbiddenError } from "@shared/error";
import {
  channelsFor,
  DEVICE_TYPES,
  type PlatformFeature,
} from "@pingo/shared-types";

import {
  GetDeviceActivityReportUseCase,
  GetResponseTimeReportUseCase,
  GetUnansweredReportUseCase,
} from "@modules/conversations/application/use-case/reports";
import { GetEmailCampaignsReportUseCase } from "@modules/email-marketing/application/use-case/reports";
import { GetPipelineAnalyticsUseCase } from "@modules/pipeline/application/use-case/reports/get-pipeline-analytics.use-case";
import { GetPipelineReportUseCase } from "@modules/pipeline/application/use-case/reports";
import {
  DevicesStatsArgsSchema,
  MAX_MESSAGES_REPORT_DAYS,
  MAX_REPORT_DAYS,
  MAX_UNANSWERED_CHATS,
  ReportsEmailCampaignsArgsSchema,
  ReportsPipelineArgsSchema,
  ReportsConversionArgsSchema,
  ReportsStageTimeArgsSchema,
  ReportsAgentWorkArgsSchema,
  ReportsResponseTimeArgsSchema,
  ReportsUnansweredArgsSchema,
} from "@modules/public-api/application/dto/mcp-reports-tool.dto";
import { agentOf, assigneeFilterOf, CHAT_ASSIGNEE } from "./assignee-argument";
import { readTool } from "./read-tool.builder";
import { untrusted } from "./tool-answer";
import type { WhatsAppTool } from "./whatsapp-tools.service";

const scope = (features?: readonly PlatformFeature[]) =>
  features ? { types: channelsFor(features) } : {};
const instant = (what: string) => ({
  type: "string",
  format: "date-time",
  description: `${what} An ISO 8601 instant with its offset, for example 2026-01-31T00:00:00-03:00.`,
});
const FROM = instant("Start of the period (included).");
const TO = instant("End of the period (not included).");
const DEVICE_ID = {
  type: "string",
  description: "Only this device (its id, from devices_list).",
};
export function createReportsTools(deps: {
  getPipelineAnalytics: () => GetPipelineAnalyticsUseCase;
  getAgentWorkReport: () => GetAgentWorkReportUseCase;
  getResponseTimeReport: () => GetResponseTimeReportUseCase;
  getUnansweredReport: () => GetUnansweredReportUseCase;
  getPipelineReport: () => GetPipelineReportUseCase;
  getEmailCampaignsReport: () => GetEmailCampaignsReportUseCase;
  getDeviceActivityReport: () => GetDeviceActivityReportUseCase;
}) {
  /**
   * The numbers of the account over a period: they only read, and each answer
   * is bounded. The period is the caller's to choose, in the user's time zone:
   * the account has none stored.
   */
  const pipelineAnalytics = () => deps.getPipelineAnalytics();
  const pipelineId = {
    type: "string",
    format: "uuid",
    description: "From pipelines_list.",
  };
  const workReport = () => deps.getAgentWorkReport();
  const REPORTS_TOOLS: WhatsAppTool[] = [
    readTool({
      name: "reports_response_time",
      hints: READS,
      output: reportsResponseTimeOutput,
      title: "Time to the first answer",
      description: `How long people waited for the first answer, in chats with a person (no groups): the median, p90 and average in seconds, how many waits were answered and how many still have no answer, for authorized channels and per device. A wait starts at the first message a person sends after one of ours and ends at our next message, whoever sent it. Assignee filters the CURRENT portfolio, regardless of who replied. With compare, comparison holds the baseline and delta is current total minus baseline total. Only starts in the period count, even if answered later. Excludes groups, failed sends and reactions. For a target, withinTarget counts answered waits at or below targetSeconds (use answered as denominator, report waiting separately). Period up to ${MAX_MESSAGES_REPORT_DAYS} days. Pass nextCursor as cursor to continue authorized devices in pages of 20.`,
      properties: {
        cursor: { type: "string", maxLength: 1000 },
        from: FROM,
        to: TO,
        deviceId: DEVICE_ID,
        channel: {
          type: "string",
          enum: [...DEVICE_TYPES],
          description: "Only this authorized channel.",
        },
        assignee: {
          description:
            "Current holder: me, user, agent, none, {userId} or {agentId}.",
          oneOf: [
            ...CHAT_ASSIGNEE.oneOf,
            { type: "string", enum: ["agent"] },
            {
              type: "object",
              properties: { userId: { type: "string", format: "uuid" } },
              required: ["userId"],
              additionalProperties: false,
            },
          ],
        },
        compare: {
          type: "object",
          properties: { from: FROM, to: TO },
          required: ["from", "to"],
          additionalProperties: false,
          description:
            "Optional baseline, same filters. Prefer an equal duration.",
        },
        targetSeconds: {
          type: "integer",
          minimum: 1,
          maximum: 604800,
          description:
            "Optional first reply target in seconds, inclusive. Omit when unknown.",
        },
      },
      required: ["from", "to"],
      args: ReportsResponseTimeArgsSchema,
      run: async ({ channel, assignee, ...query }, { access, agent }) => {
        const allowed = scope(access.features);
        if (channel && allowed.types && !allowed.types.includes(channel))
          throw new ForbiddenError("Channel unavailable");
        return untrusted(
          await deps.getResponseTimeReport().execute(access.accountId, {
            ...query,
            ...(channel ? { types: [channel] } : allowed),
            ...(assignee && {
              assignee:
                assignee === "me" ? { agentId: agentOf(agent).id } : assignee,
            }),
          }),
        );
      },
    }),

    readTool({
      name: "reports_unanswered",
      hints: READS,
      output: reportsUnansweredOutput,
      title: "Conversations without an answer",
      description: `On authorized channels, the chats where a person wrote last and nobody answered: how many (total) and the ones that wait the longest (oldest). Pending handoffs are separate. A chat may already have an answer and still need a person. It only reads, and reserves nothing: to answer them, use chats_waiting. With from and to, only who waits since a moment of that period.`,
      properties: {
        from: instant("Only who waits since this moment or later."),
        to: instant("Only who waits since before this moment."),
        deviceId: DEVICE_ID,
        assignee: CHAT_ASSIGNEE,
        includeGroups: {
          type: "boolean",
          description:
            "Also the groups where somebody wrote last. Default false.",
        },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: MAX_UNANSWERED_CHATS,
          description: "How many of the oldest to list. Default 20.",
        },
      },
      args: ReportsUnansweredArgsSchema,
      run: async ({ from, to, assignee, ...filter }, { access, agent }) =>
        untrusted(
          await deps.getUnansweredReport().execute(access.accountId, {
            ...filter,
            ...scope(access.features),
            since: { from, to },
            assignee: assigneeFilterOf(assignee, agent),
          }),
        ),
    }),

    readTool({
      name: "reports_pipeline",
      hints: READS,
      output: reportsPipelineOutput,
      title: "Pipeline report",
      description: `For each pipeline: the open deals per stage as they are now (count and value), and in the period the deals created, won and lost (count and value, by the date they closed), the win rate, why deals were lost, and the moves between stages taken from the deals' history (how many deals went from one stage to another; forward says it was to a later stage). Values are in cents. Top-level totals cover all matching pipelines. Win rate is won / (won + lost), null without closes. Details cover 30 pipelines, 20 reasons per pipeline and 200 move pairs overall. Check hasMore, lostReasonsTruncated and movesTruncated. Use pipelineId for individual detail. A deal reopened after it closed is not counted as won or lost. At most ${MAX_REPORT_DAYS} days.`,
      properties: {
        from: FROM,
        to: TO,
        pipelineId: {
          type: "string",
          description: "Only this pipeline (its id, from pipelines_list).",
        },
      },
      required: ["from", "to"],
      args: ReportsPipelineArgsSchema,
      run: async (query, { access }) =>
        untrusted(
          await deps.getPipelineReport().execute(access.accountId, query),
        ),
    }),

    readTool({
      name: "reports_conversion",
      hints: READS,
      output: reportsConversionOutput,
      title: "Deal conversion by source or tag",
      description:
        "Current outcomes of deals created in [from,to), up to 366 days. Default source is the contact acquisition source. Current contactTag and dealTag require Tags. A deal can appear in several tags. untagged has a null label. Total counts each deal once across all pages. conversionRate = won / created. winRate = won / closed. Follow nextCursor with unchanged filters.",
      properties: {
        from: FROM,
        to: TO,
        pipelineId,
        groupBy: { type: "string", enum: ["source", "contactTag", "dealTag"] },
        limit: { type: "integer", minimum: 1, maximum: 100 },
        cursor: { type: "string" },
      },
      required: ["from", "to"],
      args: ReportsConversionArgsSchema,
      run: async (query, { access }) => {
        if (
          query.groupBy !== "source" &&
          access.features &&
          !access.features.includes("TAGS")
        )
          throw new ForbiddenError("Tags unavailable");
        return untrusted(
          await pipelineAnalytics().conversion({
            ...query,
            accountId: access.accountId,
          }),
        );
      },
    }),
    readTool({
      name: "reports_stage_time",
      hints: READS,
      output: reportsStageTimeOutput,
      title: "Time in each sales stage",
      description:
        "Per current non-terminal stage, median and p90 seconds of visits ending in [from,to), up to 366 days. Each move, win or loss ends a visit. Repeat visits count again. unmatchedExits lack a matching recorded entry or live stage and are excluded. Open ages describe today's pipeline across all dates.",
      properties: { from: FROM, to: TO, pipelineId },
      required: ["from", "to", "pipelineId"],
      args: ReportsStageTimeArgsSchema,
      run: async (query, { access }) =>
        untrusted(
          await pipelineAnalytics().stageTime({
            ...query,
            accountId: access.accountId,
          }),
        ),
    }),
    readTool({
      name: "reports_email_campaigns",
      hints: READS,
      output: reportsEmailCampaignsOutput,
      title: "E-mail campaign results",
      description: `The results of the e-mail campaigns whose send started in the period: for each one and in total, the audience, sent, delivered, opened, clicked, bounced, complained (spam), failed, suppressed, unsubscribed and skipped, with the rates (delivered of sent; opened and clicked of delivered). Null is not measured: raw text campaigns do not tell opens, and their clicks only once there is one. In the totals, opened, clicked and their rates are of the HTML campaigns only. The numbers are each campaign's as they are now. At most ${MAX_REPORT_DAYS} days and 100 campaigns per page, newest first. When totalsScope is page, pass nextCursor as cursor with the same dates until null. Sum counts across pages and recompute rates from counts (opens and clicks over the delivered of the HTML campaigns), never average percentages.`,
      properties: {
        from: FROM,
        to: TO,
        cursor: {
          type: "string",
          minLength: 1,
          maxLength: 128,
          description: "nextCursor from the previous page of this period.",
        },
      },
      required: ["from", "to"],
      args: ReportsEmailCampaignsArgsSchema,
      run: async (query, { access }) =>
        untrusted(
          await deps.getEmailCampaignsReport().execute(access.accountId, query),
        ),
    }),

    readTool({
      name: "reports_agent_work",
      requiresAgent: true,
      hints: READS,
      output: reportsAgentWorkOutput,
      title: "Agent queue outcomes",
      description: `Current status of your visible works created in the period (up to ${MAX_REPORT_DAYS} days). Open = waiting + sending + delivered. Done can include legacy receipts. Only work_done confirms completion. confirmationRate is confirmed / total, medianConfirmationSeconds runs from creation to confirmation. Use work_list, work_attempts and work_executions to investigate.`,
      properties: { from: FROM, to: TO },
      required: ["from", "to"],
      args: ReportsAgentWorkArgsSchema,
      run: async (period, { access, agent }) =>
        untrusted(
          await workReport().execute({
            accountId: access.accountId,
            agentId: agentOf(agent).id,
            ...period,
            ...(access.features && { modules: access.features }),
          }),
        ),
    }),
    readTool({
      name: "reports_team",
      hints: READS,
      output: reportsTeamOutput,
      title: "Team performance",
      description:
        "Queue outcomes by authorized agent and overall, including idle agents. Scope selected means a partial roster. Current states of work created in [from,to), up to 366 days. Only work_done confirms completion. Open = waiting + sending + delivered. confirmationRate = confirmed / total, null for idle agents. Global median is over individual confirmations. Compare equally mature periods.",
      properties: { from: FROM, to: TO },
      required: ["from", "to"],
      args: ReportsAgentWorkArgsSchema,
      run: async (period, { access }) =>
        untrusted(
          await workReport().team({
            ...period,
            accountId: access.accountId,
            ...(access.agentAccess !== "all" && { agentIds: access.agentIds }),
            ...(access.features && { modules: access.features }),
          }),
        ),
    }),
    readTool({
      name: "devices_stats",
      hints: READS,
      output: devicesStatsOutput,
      title: "Chats and messages per day",
      description: `For each authorized device, per day: how many chats had a message, and how many messages came in and went out (no reactions, no system notices, no failed sends). A day with no message is absent. The days are cut in timeZone. At most ${MAX_MESSAGES_REPORT_DAYS} days. Pass nextCursor as cursor to continue authorized devices in pages of 20.`,
      properties: {
        cursor: { type: "string", maxLength: 1000 },
        from: FROM,
        to: TO,
        timeZone: {
          type: "string",
          description:
            "The user's IANA time zone, for example America/Sao_Paulo. Default UTC.",
        },
        deviceId: DEVICE_ID,
      },
      required: ["from", "to"],
      args: DevicesStatsArgsSchema,
      run: async (query, { access }) =>
        untrusted(
          await deps
            .getDeviceActivityReport()
            .execute(access.accountId, { ...query, ...scope(access.features) }),
        ),
    }),
  ];

  return REPORTS_TOOLS;
}
