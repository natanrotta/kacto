import { z } from "zod";
import { PickerPageQuerySchema } from "@shared/dto/common.dto";
import {
  OPERATION_OPTIONS,
  ACCOUNT_EVENT_SOURCES,
  ROUTING_EVENTS,
} from "@pingo/shared-types";
const id = z.string().uuid();
export const operationRule = z
  .object({
    agentId: id,
    event: z.enum(ROUTING_EVENTS),
    priority: z.number().int().min(0).max(100),
    role: z.enum(["owner", "collaborator", "observer"]),
    source: z.enum(ACCOUNT_EVENT_SOURCES).optional(),
    author: z.enum(["user", "agent", "contact", "system"]).optional(),
    authorAgentId: id.optional(),
    channel: z.enum(["WHATSAPP", "WHATSAPP_OFFICIAL", "INSTAGRAM"]).optional(),
    deviceId: id.optional(),
    pipelineId: id.optional(),
    stageId: id.optional(),
    fromStageId: id.optional(),
    campaignId: id.optional(),
    webhookId: id.optional(),
    transferFrom: id.optional(),
    transferChat: z.boolean().optional(),
  })
  .strict()
  .refine((r) => {
    const chat = r.event.startsWith("chat."),
      mail = r.event.startsWith("email."),
      move = r.event === "deal.stage_moved";
    return !(
      (!chat && (r.deviceId || r.channel)) ||
      (!mail && r.campaignId) ||
      ((chat || mail) && r.pipelineId) ||
      (r.stageId &&
        !["deal.created", "deal.stage_moved", "deal.reopened"].includes(
          r.event,
        )) ||
      (r.fromStageId && !move) ||
      (r.webhookId && r.event !== "lead.received") ||
      (r.authorAgentId && r.author && r.author !== "agent") ||
      (r.transferFrom &&
        (!r.stageId ||
          !move ||
          r.role !== "owner" ||
          r.transferFrom === r.agentId)) ||
      (r.transferChat && !r.transferFrom)
    );
  }, "Incompatible filter or transfer");
export const operationConfig = z
  .object({
    revision: z.number().int().nonnegative(),
    mode: z.enum(["compare", "active"]),
    rules: z.array(operationRule).max(200),
  })
  .strict();
export const operationChoices = PickerPageQuerySchema.extend({
  field: z.enum(OPERATION_OPTIONS),
  pipelineId: id.optional(),
  excludeId: id.optional(),
});
export const operationCommand = z.discriminatedUnion("action", [
  z.object({ action: z.literal("choices"), query: operationChoices }).strict(),
  z.object({ action: z.literal("resolve"), eventId: id, agentId: id }).strict(),
  z
    .object({
      action: z.literal("get"),
      cursor: id.optional(),
      includeTraces: z.boolean().optional(),
      eventId: id.optional(),
      workId: id.optional(),
    })
    .strict(),
  z.object({ action: z.literal("simulate"), config: operationConfig }).strict(),
  z
    .object({
      action: z.literal("apply"),
      config: operationConfig,
      managerTokenId: id.nullable().optional(),
    })
    .strict(),
  z
    .object({
      action: z.literal("rollback"),
      revision: z.number().int().positive(),
      target: z.number().int().nonnegative(),
    })
    .strict(),
]);
// Internal read projections keep targeted MCP requests out of unrelated queries.
export type OperationCommand = z.infer<typeof operationCommand> & {
  reach?: { pipelineIds: string[]; deviceIds: string[] } | undefined;
  projection?: "history" | "config" | "options" | "legacy";
};
