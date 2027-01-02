import { calendarAccess } from "@modules/ai-actions/domain/value-object/calendar-visibility";
import { cursorTool } from "./cursor-tool";
import type { createScheduledTools } from "@modules/public-api/application/service/scheduled-messages-tools.service";
import {
  actionsGetOutput,
  actionsListOutput,
  agentsGetOutput,
  agentsListOutput,
  myInstructionsOutput,
  myWorkOutput,
  workListOutput,
  workEventsOutput,
  workAttemptsOutput,
  workExecutionsOutput,
} from "./agent-outputs";
import {
  ADDS,
  READS,
  REMOVES,
  SETS,
} from "@modules/public-api/application/service/tool-hints";

import { z } from "zod";
import {
  type AiActionBodyDTO,
  type PlatformFeature,
  AGENT_WORK_STOPS,
  AI_ACTION_STATUSES,
  AI_ACTION_VALID_HOURS,
  MAX_WORK_EVENTS,
  PLATFORM_FEATURES,
  isFeatureActive,
} from "@kacto/shared-types";

import { bodyForAgent } from "@modules/public-api/application/action/action-body";
import type { Agent } from "@modules/ai-actions/domain/entity/agent.entity";
import {
  CancelAiActionUseCase,
  GetAiActionUseCase,
  ListAiActionsUseCase,
} from "@modules/ai-actions/application/use-case/actions";
import { DescribeAgentsUseCase } from "@modules/ai-actions/application/use-case/agents";
import {
  FinishAgentWorkUseCase,
  ReadAgentWorkUseCase,
  ListAgentWorksUseCase,
  TakeNextWorkUseCase,
} from "@modules/ai-actions/application/use-case/works";
import type { IAgentWorksRepository } from "@modules/ai-actions/domain/repository/agent-works-repository.interface";
import type { IConversationsRepository } from "@modules/conversations/domain/repository/conversations-repository.interface";
import { dealCardDTO } from "@modules/pipeline/application/service/deal-card";
import type { IDealsRepository } from "@modules/pipeline/domain/repository/deals-repository.interface";
import {
  DoneWorkArgsSchema,
  GetActionArgsSchema,
  ActionDetailArgsSchema,
  ListActionsArgsSchema,
  ListWorksArgsSchema,
  MAX_ACTIONS_PAGE,
  MAX_WORK_SUMMARY,
  MyWorkArgsSchema,
  NextWorkArgsSchema,
} from "@modules/public-api/application/dto/mcp-tool.dto";
import { agentOf } from "./assignee-argument";
import { readTool } from "./read-tool.builder";
import { plain, type ToolContent, wholeUntrusted } from "./tool-answer";
import type { Output } from "./output-schema";

import type { ToolContext, WhatsAppTool } from "./whatsapp-tools.service";

/** Ties what a tool answers to what it says it answers. */
const answering = <Data>(
  tool: Omit<WhatsAppTool, "output" | "run"> & {
    output: Output<Data>;
    run(
      args: unknown,
      context: ToolContext,
    ): Promise<ToolContent<NoInfer<Data>>[]>;
  },
): WhatsAppTool => tool;

const GetArgsSchema = z.object({ key: z.string().trim().min(1) }).strict();

/** How much of each kind `my_work` shows: a summary, not a list to page. */
const MY_WORK_LIMIT = 50;
export function createAgentsTools(deps: {
  conversationsRepository: () => IConversationsRepository;
  dealsRepository: () => IDealsRepository;
  agentWorksRepository: () => IAgentWorksRepository;
  readAgentWork: () => ReadAgentWorkUseCase;
  describeAgents: () => DescribeAgentsUseCase;
  getAiAction: () => GetAiActionUseCase;
  listAiActions: () => ListAiActionsUseCase;
  cancelAiAction: () => CancelAiActionUseCase;
  takeNextWork: () => TakeNextWorkUseCase;
  finishAgentWork: () => FinishAgentWorkUseCase;
  listAgentWorks: () => ListAgentWorksUseCase;
  waitingOf: ReturnType<typeof createScheduledTools>["waitingOf"];
}) {
  const { waitingOf } = deps;

  /** The agent's chats, the most recent first. */
  const chatsOf = async (accountId: string, agentId: string) => {
    const { chats, next } = await deps
      .conversationsRepository()
      .listInbox(accountId, {
        tab: "all",
        assignee: { agentId },
        limit: MY_WORK_LIMIT,
      });
    return {
      items: chats.map((preview) => {
        const chat = preview.toJSON();
        return {
          chatId: chat.id,
          deviceId: chat.deviceId,
          type: chat.type,
          jid: chat.jid,
          name: chat.name,
          phone: chat.phone,
          contactId: chat.contactId,
          isGroup: chat.isGroup,
          unreadCount: chat.unreadCount,
          waitingSince: chat.waitingSince,
          lastMessageAt: chat.lastMessageAt,
          windowClosesAt: chat.windowClosesAt,
        };
      }),
      hasMore: next !== null,
    };
  };

  /** Limit after ordering across every pipeline, so late stages cannot starve. */
  const dealsOf = async (accountId: string, agentId: string) => {
    const cards = await deps
      .dealsRepository()
      .listOpenByAgent(accountId, agentId, MY_WORK_LIMIT + 1);
    return {
      items: cards
        .slice(0, MY_WORK_LIMIT)
        .map(dealCardDTO)
        .map(({ contact, ...deal }) => ({
          ...deal,
          contact: { id: contact.id, name: contact.name, phone: contact.phone },
        })),
      hasMore: cards.length > MY_WORK_LIMIT,
    };
  };

  /** How many works wait for the agent, and how many it has. */
  const queueOf = async (
    accountId: string,
    agent: Agent,
    modules?: readonly PlatformFeature[],
  ) => {
    const { waiting, withAgent } = await deps
      .agentWorksRepository()
      .count({ accountId, agentId: agent.id, ...(modules && { modules }) });
    return { waiting, withYou: withAgent, paused: !agent.takesWork };
  };

  /**
   * An action as its agent reads it. The code is what the user answers a
   * WhatsApp notice with, a device's webhook addresses are settings of the
   * account, and some fields are only for who approves (a campaign's sender):
   * none is the agent's to read.
   */
  const forAgent = <Row extends { code?: unknown; body?: unknown }>(
    row: Row,
  ): Omit<Row, "code"> => {
    const rest: Omit<Row, "code"> & { code?: unknown } = { ...row };
    delete rest.code;
    const body = rest.body as
      { kind?: unknown; blocks?: unknown } | null | undefined;
    if (body?.kind === "webhooks") return { ...rest, body: null };
    return Array.isArray(body?.blocks)
      ? { ...rest, body: bodyForAgent(body as AiActionBodyDTO) }
      : rest;
  };

  const readWork = () => deps.readAgentWork();
  const workPage = {
    requiresAgent: true,
    hints: READS,
    required: ["workId"],
    properties: {
      workId: {
        type: "string",
        format: "uuid",
        description: "The id from work_list.",
      },
      cursor: {
        type: "string",
        minLength: 1,
        maxLength: 200,
        description: "nextCursor of this same history.",
      },
      limit: {
        type: "integer",
        minimum: 1,
        maximum: MAX_ACTIONS_PAGE,
        description: "Page size. Default 20.",
      },
    },
    args: ListWorksArgsSchema.omit({ finished: true }).extend({
      workId: z.string().uuid(),
    }),
  };
  const workScope = ({ agent, access }: ToolContext) => ({
    accountId: access.accountId,
    agentId: agentOf(agent).id,
    ...(access.features && { modules: access.features }),
  });

  /**
   * Who the agents of the account are, what each may do, and the queue of the
   * one of the connection. An orchestrator reads the agents once and gives each
   * only the tools of the actions that are not `blocked`.
   */
  const AGENTS_TOOLS: WhatsAppTool[] = [
    answering({
      name: "agents_list",
      hints: READS,
      output: agentsListOutput,
      title: "List agents and policies",
      description:
        "Lists the account's agents and, for each action, the agent's mode: direct (done at once), approval (waits for the user) or blocked (refused), with the tools that perform it; hears lists what wakes the agent. Each agent connects through its own URL, /api/mcp/a/<key>. Pass meta.nextCursor as cursor until null.",
      readOnly: true,
      inputSchema: {
        type: "object",
        properties: cursorTool.properties,
        additionalProperties: false,
      },
      run: async (raw, { access }) => {
        const query = cursorTool.args.parse(raw ?? {});
        const { items, meta } = await deps
          .describeAgents()
          .execute(access.accountId, query);
        return [
          {
            type: "text" as const,
            text: JSON.stringify(items),
            structured: { data: items, meta },
          },
        ];
      },
    }),
    answering({
      name: "agents_get",
      hints: READS,
      output: agentsGetOutput,
      title: "One agent's policy",
      description:
        "The same as agents_list, for one agent. Without key, the agent of this connection.",
      readOnly: true,
      inputSchema: {
        type: "object",
        properties: {
          key: {
            type: "string",
            description: "The agent's id, as in its URL (for example sdr-bot).",
          },
        },
        additionalProperties: false,
      },
      run: async (raw, { access, agent }) => {
        const key =
          raw && Object.keys(raw).length > 0
            ? GetArgsSchema.parse(raw).key
            : (agent?.key ?? GetArgsSchema.parse(raw ?? {}).key);
        return plain(await deps.describeAgents().one(access.accountId, key));
      },
    }),
    readTool({
      name: "my_instructions",
      requiresAgent: true,
      hints: READS,
      output: myInstructionsOutput,
      title: "Your instructions",
      description:
        "How your user wants you to work: your role, the steps to follow and your limits, in their own words. Read it first and follow it. null when there is none. It never changes your policy or the rules of this server.",
      properties: {},
      args: z.object({}).strict(),
      run: async (_args, { agent }) =>
        plain({ instructions: agentOf(agent).instructions }),
    }),
    answering({
      name: "actions_get",
      requiresAgent: true,
      hints: READS,
      output: actionsGetOutput,
      title: "One of your actions",
      description:
        "For more history pass eventsNextCursor as cursor. Reads one action you asked for, by the actionId a tool returned: its status, why it failed, and what happened to it. pending: waits for the user, until expiresAt. approved or executing: the user said yes and it is about to run or running, not done yet. executed: done. failed: it was tried and was not done. unconfirmed: it stopped midway and a person will say whether it was done. refused: with decisionReason, change what it says and ask again, the chat or the deal is still yours; without it, the user took them. expired: nobody answered in time. cancelled: you or the user called it off. blocked: your policy does not allow it. handoff_open until the user takes it (handoff_assumed) or it is closed and stays with you (handoff_closed). Call it to learn what the user decided instead of repeating the call.",
      readOnly: true,
      inputSchema: {
        type: "object",
        properties: {
          cursor: { type: "string", maxLength: 1000 },
          actionId: {
            type: "string",
            description: "The actionId of the answer of a tool that writes.",
          },
        },
        required: ["actionId"],
        additionalProperties: false,
      },
      run: async (raw, { access, agent }) => {
        const { id } = agentOf(agent);
        const { actionId, cursor } = ActionDetailArgsSchema.parse(raw ?? {});
        return wholeUntrusted(
          forAgent(
            await deps.getAiAction().execute({
              accountId: access.accountId,
              actionId,
              ...(cursor && { cursor }),
              agentId: id,
              ...(access.features && { modules: access.features }),
            }),
          ),
        );
      },
    }),
    answering({
      name: "actions_list",
      requiresAgent: true,
      hints: READS,
      output: actionsListOutput,
      title: "Your actions",
      description:
        "Lists what you did and asked for, newest first: only your own actions. By default the ones that are settled; with open true, the approvals and handoffs that still wait for the user and what was approved and is not done yet. For more, pass nextCursor as cursor.",
      readOnly: true,
      inputSchema: {
        type: "object",
        properties: {
          open: {
            type: "boolean",
            description:
              "true: what waits for the user or is running. false (default): everything else.",
          },
          statuses: {
            type: "array",
            items: { type: "string", enum: [...AI_ACTION_STATUSES] },
            description: "Only these statuses.",
          },
          cursor: {
            type: "string",
            description: "nextCursor of the previous page.",
          },
          limit: {
            type: "integer",
            minimum: 1,
            maximum: MAX_ACTIONS_PAGE,
            description: "How many to return. Default 20.",
          },
        },
        additionalProperties: false,
      },
      run: async (raw, { access, agent }) => {
        const { id } = agentOf(agent);
        const { open, ...filter } = ListActionsArgsSchema.parse(raw ?? {});
        const { items, nextCursor } = await deps.listAiActions().execute({
          accountId: access.accountId,
          tab: open ? "pending" : "history",
          includeCalendar: calendarAccess(access.features ?? PLATFORM_FEATURES),
          agentIds: [id],
          ...filter,
        });
        return wholeUntrusted({ items: items.map(forAgent), nextCursor });
      },
    }),
    {
      name: "actions_cancel",
      hints: REMOVES,
      title: "Give up a request",
      description: `Calls off something of yours that still waits for the user: a request (pending), which is then never done, or a handoff nobody took (handoff_open), and the chat or the deal goes on with you. Use it when it makes no sense any more, or to ask again with other data. What was approved cannot be called off. A request nobody answers expires by itself after ${AI_ACTION_VALID_HOURS} hours.`,
      readOnly: false,
      inputSchema: {
        type: "object",
        properties: {
          actionId: {
            type: "string",
            description: "The actionId of the answer of a tool that writes.",
          },
        },
        required: ["actionId"],
        additionalProperties: false,
      },
      run: async (raw, { access, agent }) => {
        const { id } = agentOf(agent);
        const { actionId } = GetActionArgsSchema.parse(raw ?? {});
        const { status } = await deps.cancelAiAction().execute({
          accountId: access.accountId,
          agentId: id,
          actionId,
          includeCalendar: calendarAccess(access.features ?? PLATFORM_FEATURES),
        });
        return plain({ actionId, status });
      },
    },
    answering({
      name: "my_work",
      requiresAgent: true,
      hints: READS,
      output: myWorkOutput,
      title: "What is yours",
      description:
        "What you hold now: the chats you are the assignee of (most recent first), your open deals (longest in their stage first), your requests that wait for the user or are running (approvals and handoffs), the messages you scheduled that still wait for their time, and how many works your queue has (work_next takes the next one). Up to 50 of each; hasMore says there are more. Start a session here to pick up where you stopped, and read what is around an item with context_get (its chatId, or the id of the deal).",
      readOnly: true,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      run: async (raw, { access, agent }) => {
        const connected = agentOf(agent);
        const { id } = connected;
        MyWorkArgsSchema.parse(raw ?? {});
        const { accountId, features } = access;
        const [queue, chats, deals, pending, scheduled] = await Promise.all([
          queueOf(accountId, connected, features),
          chatsOf(accountId, id),
          dealsOf(accountId, id),
          deps.listAiActions().execute({
            accountId,
            tab: "pending",
            includeCalendar: calendarAccess(features ?? PLATFORM_FEATURES),
            agentIds: [id],
            limit: MY_WORK_LIMIT,
          }),
          !features || isFeatureActive(features, "SCHEDULED_MESSAGES")
            ? waitingOf(accountId, id, MY_WORK_LIMIT)
            : { items: [], hasMore: false },
        ]);
        return wholeUntrusted({
          queue,
          chats,
          deals,
          scheduled,
          pending: {
            items: pending.items.map(forAgent),
            hasMore: pending.nextCursor !== null,
          },
        });
      },
    }),
    {
      name: "work_next",
      hints: ADDS,
      title: "Take the next work",
      description: `Use work_next when you have no webhook. It reserves one work for 10 minutes, until reservedUntil. Call work_done with data.workId before then or the work can be queued again. For agent.work, data.subject identifies a deal, contact, chat, batch or device. data.eventTypes lists the types. data.events includes up to ${MAX_WORK_EVENTS} events in order. If data.moreEvents is positive, use work_events with data.workId to read all available events. For action.decided, read data.actionId, decision and result instead. When work is null, check paused and nextAt.`,
      readOnly: false,
      inputSchema: {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      run: async (raw, { access, agent }) => {
        const connected = agentOf(agent);
        NextWorkArgsSchema.parse(raw ?? {});
        const next = await deps
          .takeNextWork()
          .execute(connected, access.features);
        return wholeUntrusted(
          next.work
            ? { work: next.work, reservedUntil: next.reservedUntil }
            : { work: null, paused: next.isPaused, nextAt: next.nextAt },
        );
      },
    },
    {
      name: "work_done",
      hints: SETS,
      title: "Finish a work",
      description:
        "Ends a work you took with work_next or got by webhook, with one sentence on what you did, which the user reads in your queue. Calling it again changes nothing.",
      readOnly: false,
      inputSchema: {
        type: "object",
        properties: {
          workId: { type: "string", description: "The workId of the work." },
          summary: {
            type: "string",
            maxLength: MAX_WORK_SUMMARY,
            description: "What you did about it, in one sentence.",
          },
        },
        required: ["workId"],
        additionalProperties: false,
      },
      run: async (raw, { access, agent }) => {
        const { id } = agentOf(agent);
        const { workId, summary } = DoneWorkArgsSchema.parse(raw ?? {});
        await deps.finishAgentWork().execute({
          accountId: access.accountId,
          agentId: id,
          workId,
          summary: summary ?? null,
        });
        return plain({ workId, status: "done" });
      },
    },
    answering({
      name: "work_events",
      requiresAgent: true,
      hints: READS,
      output: workEventsOutput,
      title: "Events of one work",
      description:
        "Read all available events of your work by workId, in sequence order. Pass nextAfter as after until null. Incomplete means some references expired or predate full tracking. Action decisions are separate messages.",
      readOnly: true,
      inputSchema: {
        type: "object",
        properties: {
          workId: { type: "string" },
          after: { type: "integer", minimum: 0, maximum: 2147483647 },
          limit: { type: "integer", minimum: 1, maximum: 100 },
        },
        required: ["workId"],
        additionalProperties: false,
      },
      run: async (raw, { access, agent }) => {
        const { id } = agentOf(agent);
        const page = z
          .object({
            workId: z.string().uuid(),
            after: z.number().int().min(0).max(2147483647).default(0),
            limit: z.number().int().min(1).max(100).default(50),
          })
          .strict()
          .parse(raw);
        return wholeUntrusted(
          await readWork().events({
            ...page,
            accountId: access.accountId,
            agentId: id,
            ...(access.features && { modules: access.features }),
          }),
        );
      },
    }),
    readTool({
      ...workPage,
      name: "work_attempts",
      title: "Delivery attempts of a work",
      output: workAttemptsOutput,
      description:
        "Your work's webhook deliveries or pull reservations, newest first. Check outcome, httpCode and nextAt before retrying. An accepted delivery alone does not confirm completion. Pass nextCursor as cursor until null.",
      run: async (page, context) => {
        const { items, nextCursor } = await readWork().attempts({
          ...workScope(context),
          ...page,
        });
        // Exclude provider errors and any payload the receiver may have echoed.
        return wholeUntrusted({
          items: items.map(({ error: _error, ...attempt }) => attempt),
          nextCursor,
        });
      },
    }),
    readTool({
      ...workPage,
      name: "work_executions",
      title: "Actions linked to a work",
      output: workExecutionsOutput,
      description:
        "All actions linked by workId to your work, oldest first, including those beyond the work_list preview. Pass nextCursor as cursor until null. Use each id as actionId in actions_get to check the outcome before acting again.",
      run: async (page, context) =>
        wholeUntrusted(
          await readWork().executions({ ...workScope(context), ...page }),
        ),
    }),
    answering({
      name: "work_list",
      requiresAgent: true,
      hints: READS,
      output: workListOutput,
      title: "Your queue",
      description:
        "Lists your queue, newest first, without taking anything: what waits and what is with you, or, with finished true, what ended (done, no_answer, failed, discarded). For more, pass nextCursor as cursor.",
      readOnly: true,
      inputSchema: {
        type: "object",
        properties: {
          finished: {
            type: "boolean",
            description:
              "true: what ended. false (default): what waits or is with you.",
          },
          cursor: {
            type: "string",
            description: "nextCursor of the previous page.",
          },
          limit: {
            type: "integer",
            minimum: 1,
            maximum: MAX_ACTIONS_PAGE,
            description: "How many to return. Default 20.",
          },
        },
        additionalProperties: false,
      },
      run: async (raw, { access, agent }) => {
        const { id } = agentOf(agent);
        const { finished, ...page } = ListWorksArgsSchema.parse(raw ?? {});
        const { items, nextCursor } = await deps.listAgentWorks().execute({
          accountId: access.accountId,
          agentId: id,
          open: !finished,
          ...(access.features && { modules: access.features }),
          ...page,
        });
        // A webhook may echo arbitrary data. Only expose known queue codes.
        return wholeUntrusted({
          items: items.map((work) => ({
            ...work,
            error:
              work.error === null ||
              work.error === "no_url" ||
              AGENT_WORK_STOPS.some((code) => code === work.error)
                ? work.error
                : "delivery_error",
          })),
          nextCursor,
        });
      },
    }),
  ];

  return AGENTS_TOOLS;
}
