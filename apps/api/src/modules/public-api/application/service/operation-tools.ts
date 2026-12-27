import { ROUTING_EVENTS, ACCOUNT_EVENT_SOURCES } from "@pingo/shared-types";
import { z } from "zod";
import {
  operationCommand,
  operationConfig,
} from "@modules/ai-actions/application/dto/operation.dto";
import { record, anything, list } from "./output-schema";
import { wholeUntrusted } from "./tool-answer";
import { READS, SETS } from "./tool-hints";
import type { WhatsAppTool } from "./whatsapp-tools.service";

const schemas = {
  resolve: z.object({ eventId: z.string().uuid(), agentId: z.string().uuid() }),
  get: z.object({ cursor: z.string().uuid().optional() }),
  simulate: z.object({ config: operationConfig }),
  apply: z.object({ config: operationConfig }),
  rollback: z.object({
    revision: z.number().int().positive(),
    target: z.number().int().nonnegative(),
  }),
};
const descriptions = {
  resolve:
    "Resolve a pending tie for an unchanged event. Select only a listed owner candidate.",
  get: "Read agent routing rules, options and 50 recent decisions. Pass next as cursor for more.",
  simulate:
    "Preview a complete replacement against recent decisions, without sending or saving.",
  apply:
    "Save a reviewed operation with the current revision. Compare only records predictions. Active enforces ownership. Use operation_simulate first.",
  rollback:
    "Restore a previous routing version as a new revision. Credentials never roll back.",
};
export const operationTools: WhatsAppTool[] = (
  Object.keys(schemas) as (keyof typeof schemas)[]
).map((action) => {
  const readOnly = action === "get" || action === "simulate";
  const { properties, required } = schemasFor(action);
  return {
    name: "operation_" + action,
    title: "Operation " + action,
    description:
      descriptions[action] +
      " Requires the account's designated management token.",
    readOnly,
    requiresAgent: true,
    hints: readOnly ? READS : SETS,
    inputSchema: {
      type: "object",
      properties: properties ?? {},
      required,
      additionalProperties: false,
    },
    ...(action === "get"
      ? {
          output: record({
            config: anything,
            options: anything,
            traces: list(anything),
          }),
        }
      : action === "simulate"
        ? {
            output: record({
              warnings: list(anything),
              sample: list(anything),
            }),
          }
        : {}),
    run: async (raw, { operation }) => {
      if (!operation) throw new Error("Missing operation service");
      return wholeUntrusted(
        await operation(
          operationCommand.parse({
            action,
            ...schemas[action].strict().parse(raw),
          }),
        ),
      );
    },
  };
});
function schemasFor(action: keyof typeof schemas): {
  properties: Record<string, unknown>;
  required?: string[];
} {
  const id = { type: "string", format: "uuid" },
    revision = { type: "integer", minimum: 0 };
  if (action === "resolve")
    return {
      properties: { eventId: id, agentId: id },
      required: ["eventId", "agentId"],
    };
  if (action === "get") return { properties: { cursor: id } };
  if (action === "rollback")
    return {
      properties: { revision, target: revision },
      required: ["revision", "target"],
    };
  const rule = {
    type: "object",
    properties: {
      agentId: id,
      event: { type: "string", enum: ROUTING_EVENTS },
      role: { type: "string", enum: ["owner", "collaborator", "observer"] },
      priority: { type: "integer", minimum: 0, maximum: 100 },
      source: { type: "string", enum: ACCOUNT_EVENT_SOURCES },
      author: { type: "string", enum: ["agent", "user", "contact", "system"] },
      authorAgentId: id,
      channel: {
        type: "string",
        enum: ["WHATSAPP", "WHATSAPP_OFFICIAL", "INSTAGRAM"],
      },
      deviceId: id,
      pipelineId: id,
      stageId: id,
      fromStageId: id,
      campaignId: id,
      webhookId: id,
      transferFrom: id,
      transferChat: { type: "boolean" },
    },
    required: ["agentId", "event", "role", "priority"],
    additionalProperties: false,
  };
  return {
    properties: {
      config: {
        type: "object",
        properties: {
          revision,
          mode: { type: "string", enum: ["compare", "active"] },
          rules: { type: "array", items: rule, maxItems: 200 },
        },
        additionalProperties: false,
        required: ["revision", "mode", "rules"],
      },
    },
    required: ["config"],
  };
}
