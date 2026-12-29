import { assignee, dealNote, tag } from "./crm-outputs";
import { knowledgeOutput } from "./knowledge-tools.service";
import { scheduledMessage } from "./channel-outputs";
import {
  type Output,
  anything,
  flag,
  list,
  nullable,
  optional,
  number,
  record,
  text,
} from "./output-schema";

const answer = record({ label: text, value: anything });

const overview = record({
  knowledge: optional(knowledgeOutput),
  contact: nullable(
    record({
      id: text,
      name: text,
      email: nullable(text),
      phone: nullable(text),
      instagramUsername: nullable(text),
      tags: list(tag),
      customFields: list(answer),
    }),
  ),
  deals: list(
    record({
      id: text,
      pipelineId: text,
      pipelineName: text,
      stageId: text,
      stageName: text,
      status: text,
      valueCents: nullable(number),
      assignee,
      daysInStage: number,
      createdAt: text,
    }),
  ),
  dealCustomFields: list(answer),
  notes: list(dealNote),
  chats: list(
    record({
      id: text,
      deviceId: text,
      type: text,
      jid: nullable(text),
      name: nullable(text),
      isGroup: flag,
      assignee,
      waitingSince: nullable(text),
      windowClosesAt: nullable(text),
      windowOpen: flag,
      transcript: list(text),
      scheduled: list(scheduledMessage),
    }),
  ),
  history: list(anything),
  emails: list(
    record({
      campaignId: text,
      campaignName: text,
      subject: nullable(text),
      status: text,
      sentAt: nullable(text),
      events: list(
        record({ type: text, count: number, firstAt: text, lastAt: text }),
      ),
      links: list(text),
    }),
  ),
  yourRequests: list(
    record({
      id: text,
      kind: text,
      title: text,
      status: text,
      dealId: nullable(text),
      chatId: nullable(text),
      createdAt: text,
    }),
  ),
});

const modular = record({
  work: optional(record({ id: text, status: text, expiresAt: nullable(text) })),
  subject: optional(
    record({
      chatId: optional(text),
      contactId: optional(text),
      dealId: optional(text),
    }),
  ),
  availableActions: optional(list(anything)),
  blocks: anything,
  versions: anything,
  unchanged: optional(flag),
  available: optional(list(text)),
  templates: optional(anything),
  knowledge: optional(knowledgeOutput),
});
export const contextGetOutput: Output<typeof overview.is | typeof modular.is> =
  {
    schema: { anyOf: [overview.schema, modular.schema] },
  };
