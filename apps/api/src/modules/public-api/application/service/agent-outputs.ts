import { assignee, tag } from "./crm-outputs";
import { device, scheduledMessage } from "./channel-outputs";
import {
  anything,
  flag,
  list,
  nullable,
  number,
  optional,
  record,
  text,
} from "./output-schema";

/* What the tools of the agent itself, and of the account as a whole, answer. Each is checked against what its
 * tool returns: a field that changes there does not compile here. */

const agentActionView = record({
  action: text,
  group: text,
  mode: text,
  tools: list(text),
});
const agentPolicyView = record({
  id: text,
  key: text,
  name: text,
  active: flag,
  hasResponseWebhook: flag,
  hears: list(text),
  actions: list(agentActionView),
});
const aiActionBody = record({ version: number, blocks: list(anything) });
const named = record({ id: text, name: text });
const aiActionEvent = record({
  id: text,
  type: text,
  detail: anything,
  by: nullable(named),
  createdAt: text,
});
const happened = record({ id: text, type: text, occurredAt: text });
const subject = record({ type: text, id: text, label: nullable(text) });
const aiActionWork = record({
  id: text,
  events: list(happened),
  subject,
  eventTypes: list(text),
  eventCount: number,
});
const actionFields = {
  status: text,
  id: text,
  agent: record({ id: text, key: text, name: text, color: number }),
  kind: text,
  mode: text,
  title: text,
  summary: nullable(text),
  reason: nullable(text),
  target: nullable(record({ type: text, label: text })),
  chatId: nullable(text),
  dealId: nullable(text),
  contactId: nullable(text),
  campaignId: nullable(text),
  pipelineId: nullable(text),
  error: nullable(text),
  decidedVia: nullable(text),
  decidedBy: nullable(named),
  decidedAt: nullable(text),
  decisionReason: nullable(text),
  expiresAt: nullable(text),
  workId: nullable(text),
  createdAt: text,
};
const actionLine = record(actionFields);
const agentWork = record({
  id: text,
  subject,
  status: text,
  events: list(happened),
  eventTypes: list(text),
  eventCount: number,
  attempts: number,
  confirmedAt: optional(nullable(text)),
  via: optional(nullable(text)),
  requiresConfirmation: optional(nullable(flag)),
  error: nullable(text),
  summary: nullable(text),
  actions: list(record({ id: text, title: text, status: text })),
  createdAt: text,
  dueAt: text,
  deliveredAt: nullable(text),
  finishedAt: nullable(text),
  canResend: flag,
});
const agentWorks = record({
  items: list(agentWork),
  nextCursor: nullable(text),
});
const template = record({
  id: text,
  name: text,
  language: text,
  category: text,
  status: text,
  canSend: flag,
});

export const agentsListOutput = {
  cursorPage: true as const,
  ...list(agentPolicyView),
};
export const agentsGetOutput = agentPolicyView;
export const myInstructionsOutput = record({ instructions: nullable(text) });
export const actionsGetOutput = record({
  ...actionFields,
  body: nullable(aiActionBody),
  events: list(aiActionEvent),
  eventsNextCursor: optional(text),
  work: optional(nullable(aiActionWork)),
  approvalEffect: nullable(text),
});
export const actionsListOutput = record({
  items: list(actionLine),
  nextCursor: nullable(text),
});
export const myWorkOutput = record({
  queue: record({ waiting: number, withYou: number, paused: flag }),
  chats: record({
    items: list(
      record({
        chatId: text,
        deviceId: text,
        type: text,
        jid: nullable(text),
        name: nullable(text),
        phone: nullable(text),
        contactId: nullable(text),
        isGroup: flag,
        unreadCount: number,
        waitingSince: nullable(text),
        lastMessageAt: nullable(text),
        windowClosesAt: nullable(text),
      }),
    ),
    hasMore: flag,
  }),
  deals: record({
    items: list(
      record({
        contact: record({ id: text, name: text, phone: nullable(text) }),
        id: text,
        pipelineId: text,
        stageId: text,
        status: text,
        stageEnteredAt: text,
        lostReason: nullable(text),
        closedAt: nullable(text),
        valueCents: nullable(number),
        contactTags: list(tag),
        dealTags: list(tag),
        assignee,
        createdAt: text,
      }),
    ),
    hasMore: flag,
  }),
  scheduled: record({ items: list(scheduledMessage), hasMore: flag }),
  pending: record({ items: list(actionLine), hasMore: flag }),
});
export const workAttemptsOutput = record({
  items: list(
    record({
      id: text,
      via: text,
      attempt: number,
      outcome: text,
      httpCode: nullable(number),
      startedAt: text,
      finishedAt: nullable(text),
      nextAt: nullable(text),
    }),
  ),
  nextCursor: nullable(text),
});
export const workExecutionsOutput = record({
  items: list(record({ id: text, title: text, status: text, createdAt: text })),
  nextCursor: nullable(text),
});
export const workListOutput = agentWorks;
export const workEventsOutput = record({
  events: list(anything),
  nextAfter: nullable(number),
  incomplete: flag,
});
export const eventsListOutput = record({
  events: list(anything),
  cursor: number,
  hasMore: flag,
});
export const accountOverviewOutput = record({
  devices: optional(list(device)),
  devicesNextCursor: optional(text),
  agentsNextCursor: optional(text),
  pipelinesNextCursor: optional(text),
  pipelineGroups: optional(
    list(
      record({
        id: text,
        name: text,
        pipelines: list(
          record({
            id: text,
            name: text,
            dealCount: number,
            stageCount: number,
            stages: optional(
              list(
                record({ id: text, name: text, kind: text, dealCount: number }),
              ),
            ),
          }),
        ),
      }),
    ),
  ),
  tags: optional(
    record({
      total: number,
      items: list(record({ id: text, label: text, contactCount: number })),
    }),
  ),
  whatsappTemplates: optional(
    record({
      total: number,
      items: list(template),
      truncated: optional(flag),
      nextCursor: optional(text),
    }),
  ),
  agents: optional(
    list(record({ id: text, key: text, name: text, active: flag })),
  ),
});
