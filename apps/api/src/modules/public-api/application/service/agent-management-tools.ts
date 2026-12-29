import { z } from "zod";
import {
  AGENT_EVENT_TYPES,
  AGENT_COLOR_COUNT,
  AGENT_KEY_PATTERN,
  AI_ACTION_KINDS,
  AI_ACTION_MODES,
  readableEventTypes,
  type OperationView,
  type AgentDTO,
} from "@kacto/shared-types";
import {
  CreateAgentDTOSchema,
  UpdateAgentDTOSchema,
} from "@modules/ai-actions/application/dto/agent.dto";
import { BadRequestError, ForbiddenError } from "@shared/error";
import type { WhatsAppTool, ToolContext } from "./whatsapp-tools.service";
import { ADDS } from "./tool-hints";
import { allowsTool } from "./tool-features";
import { wholeUntrusted } from "./tool-answer";

const ids = {
  type: "array",
  items: { type: "string", format: "uuid" },
  maxItems: 100,
};
const flag = { type: "boolean" };
const properties = {
  name: { type: "string", minLength: 1, maxLength: 60 },
  color: { type: "integer", minimum: 0, maximum: AGENT_COLOR_COUNT - 1 },
  active: flag,
  confirmsDone: flag,
  policy: {
    type: "object",
    description: "Partial policy by action kind.",
    properties: Object.fromEntries(
      AI_ACTION_KINDS.map((a) => [
        a.key,
        {
          type: "string",
          enum: a.directAllowed
            ? AI_ACTION_MODES
            : AI_ACTION_MODES.filter((m) => m !== "direct"),
        },
      ]),
    ),
    additionalProperties: false,
  },
  hears: {
    type: "object",
    description: "Only these subscriptions change.",
    properties: Object.fromEntries(AGENT_EVENT_TYPES.map((k) => [k, flag])),
    additionalProperties: false,
  },
  reach: {
    type: "object",
    properties: { unassigned: flag, pipelineIds: ids, deviceIds: ids },
    required: ["unassigned", "pipelineIds", "deviceIds"],
    additionalProperties: false,
  },
  responseWebhookUrl: {
    type: ["string", "null"],
    description:
      "Set null to disconnect. A new URL requires the receiver's signing key in the same call.",
  },
  responseWebhookReceiverSecret: {
    type: "string",
    description:
      "Write-only whsec_ receiver key. Never put secrets in the URL.",
  },
};

async function manager(
  { operation, agent, access }: ToolContext,
  input: Partial<z.infer<typeof UpdateAgentDTOSchema>>,
) {
  if (!agent || !operation || access.agentAccess !== "all")
    throw new ForbiddenError();
  // Only a person can set the instructions that the MCP presents as trusted.
  // The dashboard DTO accepts them, even when called outside the SDK.
  if (input.instructions !== undefined) throw new ForbiddenError();
  // This call verifies the current designated, unrevoked manager token.
  const { options } = (await operation({
    action: "get",
    projection: "options",
    reach: input.reach,
    includeTraces: false,
  })) as OperationView;
  if (input.responseWebhookUrl && !input.responseWebhookReceiverSecret)
    throw new BadRequestError(
      "Include the receiver signing key when setting a webhook through MCP",
    );
  for (const field of ["pipelineId", "deviceId"] as const) {
    const known = new Set(options[field]?.map((x) => x.id));
    if (input.reach?.[`${field}s`].some((id) => !known.has(id)))
      throw new BadRequestError("Unknown " + field);
  }
  const features = access.features ?? [];
  const readable = new Set<string>(readableEventTypes(features));
  for (const [name, enabled] of Object.entries(input.hears ?? {})) {
    if (enabled && name !== "action.decided" && !readable.has(name))
      throw new ForbiddenError("Event unavailable");
  }
  for (const action of AI_ACTION_KINDS) {
    const mode = input.policy?.[action.key];
    if (
      mode &&
      mode !== "blocked" &&
      !action.tools.some((tool) => allowsTool(features, tool, false))
    )
      throw new ForbiddenError("Action unavailable");
  }
  return { accountId: access.accountId, userId: access.tokenId };
}
function saved(a: AgentDTO) {
  return wholeUntrusted({
    id: a.id,
    key: a.key,
    name: a.name,
    active: a.active,
    paused: !!a.queuePaused,
    confirmsDone: a.confirmsDone,
    hasResponseWebhook: !!a.responseWebhookUrl,
    reach: a.reach,
  });
}
export const agentManagementTools: WhatsAppTool[] = [
  {
    name: "agents_create",
    title: "Create a Kacto CRM agent",
    description:
      "Designated manager only. Provision a unique key, policy, event subscriptions and optional webhook. Starts inactive with confirmation required unless explicitly set. On key conflict read agents_get.",
    hints: ADDS,
    requiresAgent: true,
    readOnly: false,
    inputSchema: {
      type: "object",
      properties: {
        key: { type: "string", pattern: AGENT_KEY_PATTERN.source },
        ...properties,
      },
      required: ["key", "name", "color"],
      additionalProperties: false,
    },
    run: async (raw, ctx) => {
      const { key, ...settings } = z
        .object({ key: z.string().regex(AGENT_KEY_PATTERN) })
        .passthrough()
        .parse(raw);
      const input = CreateAgentDTOSchema.parse({
        active: false,
        confirmsDone: true,
        ...settings,
      });
      const actor = await manager(ctx, input);
      if (!ctx.createAgent) throw new ForbiddenError();
      return saved(
        (await ctx.createAgent({ ...actor, ...input, mcpKey: key })).agent,
      );
    },
  },
  {
    name: "agents_update",
    title: "Update a Kacto CRM agent",
    description:
      "Designated manager only. Change selected settings by agent UUID. Policy and hears merge. Reach replaces scope. Disabling cancels pending approvals. Pausing discards waiting work.",
    hints: { ...ADDS, destructive: true },
    requiresAgent: true,
    readOnly: false,
    inputSchema: {
      type: "object",
      properties: {
        agentId: { type: "string", format: "uuid" },
        ...properties,
        queuePaused: flag,
      },
      required: ["agentId"],
      additionalProperties: false,
    },
    run: async (raw, ctx) => {
      const { agentId, ...settings } = z
        .object({ agentId: z.string().uuid() })
        .passthrough()
        .parse(raw);
      const input = UpdateAgentDTOSchema.parse(settings);
      const actor = await manager(ctx, input);
      if (!ctx.updateAgent) throw new ForbiddenError();
      return saved(
        (
          await ctx.updateAgent({
            ...actor,
            ...input,
            agentId,
            mcpActorId: ctx.agent!.id,
          })
        ).agent,
      );
    },
  },
];
