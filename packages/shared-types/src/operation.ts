import type { AccountEventSource, AccountEventType } from "./account-events.js";
export const ROUTING_EVENTS = [
  "chat.message_received",
  "chat.started",
  "lead.received",
  "deal.created",
  "deal.stage_moved",
  "deal.won",
  "deal.lost",
  "deal.reopened",
  "email.opened",
  "email.clicked",
  "email.bounced",
  "email.complained",
  "email.unsubscribed",
] as const;
export type RoutingEvent = (typeof ROUTING_EVENTS)[number];
export interface RoutingRule {
  agentId: string;
  event: RoutingEvent;
  priority: number;
  role: "owner" | "collaborator" | "observer";
  source?: AccountEventSource;
  author?: "user" | "agent" | "contact" | "system";
  authorAgentId?: string;
  channel?: "WHATSAPP" | "WHATSAPP_OFFICIAL" | "INSTAGRAM";
  deviceId?: string;
  pipelineId?: string;
  stageId?: string;
  fromStageId?: string;
  campaignId?: string;
  webhookId?: string;
  transferFrom?: string;
  transferChat?: boolean;
}
export interface OperationConfig {
  revision: number;
  mode: "compare" | "active";
  rules: RoutingRule[];
}
export interface OperationContext {
  event: AccountEventType;
  source: AccountEventSource;
  author: NonNullable<RoutingRule["author"]>;
  authorAgentId?: string;
  channel?: string;
  deviceId?: string;
  pipelineId?: string;
  stageId?: string;
  fromStageId?: string;
  campaignId?: string;
  webhookId?: string;
  chatId?: string;
  dealId?: string;
  contactId?: string;
  assignedAgent?: string;
  /** Confirmed upstream agents in this deal's automatic transfer chain. */
  agentTrail?: string[];
  human?: boolean;
  group?: boolean;
}
export type DecisionReason =
  | "human"
  | "current"
  | "transfer"
  | "priority"
  | "single"
  | "tie"
  | "unavailable"
  | "uncovered"
  | "informational"
  | "changed"
  | "ambiguous"
  | "loop"
  | "reviewed";
export interface OperationDecision {
  eventId: string;
  context: OperationContext;
  candidates: {
    agentId: string;
    priority: number;
    role: RoutingRule["role"];
    rule: number | null;
  }[];
  previous: string[];
  /** Only these candidates can be selected when resolving an explicit tie. */
  finalists?: string[];
  owner: string | null;
  reason: DecisionReason;
  transferChat?: boolean;
}
export interface OperationTrace extends OperationDecision {
  revision: number;
  mode: OperationConfig["mode"];
  at: string;
  causeActionId?: string;
  originalReason?: DecisionReason;
  works: {
    id: string;
    agentId: string;
    status: string;
    confirmed: boolean;
    attempts: number;
    via: string | null;
    createdAt: string;
    deliveredAt: string | null;
    confirmedAt: string | null;
    actions: { id: string; kind: string; status: string }[];
  }[];
}
export interface OperationView {
  config: OperationConfig;
  versions: number[];
  traces: OperationTrace[];
  managerTokenId?: string | null;
  options: Record<string, { id: string; name: string; pipelineId?: string }[]>;
  next?: string;
}
export interface OperationPreview {
  warnings: { index: number; reason: string }[];
  overlaps?: {
    event: RoutingEvent;
    a: string;
    b: string;
    winner: string | null;
    filters: Partial<RoutingRule>;
  }[];
  sample: {
    eventId: string;
    event: AccountEventType;
    before: string | null;
    previous: string[];
    after: string | null;
    changed: boolean;
    reason: DecisionReason;
  }[];
}
export const OPERATION_OPTIONS = [
  "agentId",
  "authorAgentId",
  "transferFrom",
  "deviceId",
  "pipelineId",
  "stageId",
  "fromStageId",
  "campaignId",
  "webhookId",
  "tokens",
] as const;
export type OperationOption = (typeof OPERATION_OPTIONS)[number];
export type OperationChoice = {
  id: string;
  name: string;
  pipelineId?: string;
  type?: string;
};
export type OperationChoices = {
  field: OperationOption;
  cursor?: string;
  search?: string;
  pipelineId?: string;
  excludeId?: string;
};
export type OperationChoicePage =
  import("./pagination.js").CursorPage<OperationChoice>;
export type OperationInput =
  | { action: "choices"; query: OperationChoices }
  | { action: "get"; cursor?: string; includeTraces?: boolean }
  | { action: "simulate"; config: OperationConfig }
  | { action: "apply"; config: OperationConfig; managerTokenId?: string | null }
  | { action: "resolve"; eventId: string; agentId: string }
  | { action: "rollback"; revision: number; target: number };
