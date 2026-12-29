import type { OperationContext } from "@kacto/shared-types";
import type { AccountEventRecord } from "@modules/activity/domain/value-object/event-message";
export function routingContext({
  type: event,
  actor,
  subject: s,
  source,
  payload,
}: AccountEventRecord): OperationContext {
  const p = payload as Record<string, unknown>;
  const field = (key: string) =>
    typeof p[key] === "string" ? p[key] : undefined;
  return {
    event,
    source,
    author:
      actor?.type ??
      (p["by"] === "contact" || p["by"] === "agent" || p["by"] === "user"
        ? p["by"]
        : "system"),
    authorAgentId: actor?.type === "agent" ? actor.id : undefined,
    channel: field("channel"),
    deviceId: field("deviceId"),
    group: p["isGroup"] === true,
    pipelineId:
      event === "chat.started" ? undefined : (s.pipelineId ?? undefined),
    stageId: field("toStageId") ?? field("stageId"),
    fromStageId: field("fromStageId"),
    campaignId: s.campaignId ?? undefined,
    webhookId: field("webhookId"),
    chatId: s.chatId ?? undefined,
    dealId: event === "chat.started" ? undefined : (s.dealId ?? undefined),
    contactId: s.contactId ?? undefined,
    assignedAgent: s.assignee?.type === "agent" ? s.assignee.id : undefined,
    human: s.assignee?.type === "user",
  };
}
