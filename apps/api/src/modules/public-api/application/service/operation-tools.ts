import { fingerprint } from "./context-cache";
import { BadRequestError, ConflictError } from "@shared/error";
import type { OperationConfig } from "@pingo/shared-types";
import { operationRule } from "@modules/ai-actions/application/dto/operation.dto";
import { ROUTING_EVENTS, ACCOUNT_EVENT_SOURCES } from "@pingo/shared-types";
import { z } from "zod";
import {
  operationCommand,
  operationConfig,
  operationChoices,
} from "@modules/ai-actions/application/dto/operation.dto";
import { record, anything, list } from "./output-schema";
import { wholeUntrusted } from "./tool-answer";
import { READS, SETS } from "./tool-hints";
import type { WhatsAppTool } from "./whatsapp-tools.service";

const schemas = {
  resolve: z.object({ eventId: z.string().uuid(), agentId: z.string().uuid() }),
  get: z.object({
    choices: operationChoices.optional(),
    cursor: z.string().uuid().optional(),
    includeTraces: z.boolean().optional(),
  }),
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
  get: "Read agent routing rules, their referenced options and 50 recent decisions. For available options send choices with field, search and cursor. Follow options.meta.nextCursor until null. Pass next as cursor for more.",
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
      if (action === "get") {
        const { choices } = schemas.get.strict().parse(raw);
        if (choices)
          return wholeUntrusted({
            config: null,
            traces: [],
            options: await operation({ action: "choices", query: choices }),
          });
      }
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
function ruleSchema() {
  const id = { type: "string", format: "uuid" };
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
  return rule;
}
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
  if (action === "get")
    return {
      properties: {
        choices: {
          type: "object",
          additionalProperties: false,
          required: ["field"],
          properties: {
            field: {
              type: "string",
              enum: operationChoices.shape.field.options,
            },
            cursor: { type: "string" },
            search: { type: "string" },
            limit: { type: "integer", minimum: 1, maximum: 20 },
            pipelineId: id,
            excludeId: id,
          },
        },
        cursor: id,
        includeTraces: {
          type: "boolean",
          description: "Pass false to skip the 50 decisions when configuring.",
        },
      },
    };
  if (action === "rollback")
    return {
      properties: { revision, target: revision },
      required: ["revision", "target"],
    };
  const rule = ruleSchema();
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

const idSchema = { type: "string", format: "uuid" };
const index = z.number().int().min(0).max(199);
const change = z.discriminatedUnion("op", [
  z.object({ op: z.literal("add"), rule: operationRule }).strict(),
  z
    .object({ op: z.literal("update"), index, fields: z.record(z.unknown()) })
    .strict(),
  z.object({ op: z.literal("remove"), index }).strict(),
]);
const patch = z
  .object({
    revision: z.number().int().nonnegative(),
    changes: z.array(change).min(1).max(50),
  })
  .strict();
const indexSchema = { type: "integer", minimum: 0, maximum: 199 };
const fieldSchema = Object.fromEntries(
  Object.entries(ruleSchema().properties).map(([name, schema]) => [
    name,
    ruleSchema().required.includes(name)
      ? schema
      : { anyOf: [schema, { type: "null" }] },
  ]),
);
const edits = {
  type: "array",
  minItems: 1,
  maxItems: 50,
  description:
    "Use zero-based indices of the reviewed revision. Each existing index at most once. Set optional fields to null to remove them.",
  items: {
    oneOf: [
      {
        type: "object",
        properties: { op: { const: "add" }, rule: ruleSchema() },
        required: ["op", "rule"],
        additionalProperties: false,
      },
      {
        type: "object",
        properties: {
          op: { const: "update" },
          index: indexSchema,
          fields: {
            type: "object",
            minProperties: 1,
            properties: fieldSchema,
            additionalProperties: false,
          },
        },
        required: ["op", "index", "fields"],
        additionalProperties: false,
      },
      {
        type: "object",
        properties: { op: { const: "remove" }, index: indexSchema },
        required: ["op", "index"],
        additionalProperties: false,
      },
    ],
  },
};
function modify(config: OperationConfig, input: z.infer<typeof patch>) {
  if (input.revision !== config.revision)
    throw new ConflictError(
      "Reload operation_get and preview the current revision",
    );
  const rules: (OperationConfig["rules"][number] | null)[] = [...config.rules];
  const touched = new Set<number>();
  const diff = input.changes.map((c) => {
    if (c.op === "add") {
      rules.push(c.rule);
      return { op: c.op, after: c.rule };
    }
    const before = config.rules[c.index];
    if (!before || touched.has(c.index))
      throw new BadRequestError("Invalid or duplicate rule index");
    touched.add(c.index);
    if (c.op === "remove") {
      rules[c.index] = null;
      return { op: c.op, index: c.index, before };
    }
    if (!Object.keys(c.fields).length) throw new BadRequestError("No changes");
    const updated: Record<string, unknown> = { ...before };
    for (const [key, value] of Object.entries(c.fields)) {
      if (!Object.hasOwn(fieldSchema, key))
        throw new BadRequestError("Unknown routing field");
      if (value === null) delete updated[key];
      else updated[key] = value;
    }
    const after = operationRule.parse(updated);
    rules[c.index] = after;
    return { op: c.op, index: c.index, before, after };
  });
  const next = operationConfig.parse({
    ...config,
    rules: rules.filter(Boolean),
  });
  if (fingerprint(next) === fingerprint(config))
    throw new BadRequestError("No change to the operation");
  return { next, diff };
}
for (const preview of [true, false]) {
  operationTools.push({
    name: preview ? "operation_preview" : "operation_patch",
    readOnly: preview,
    requiresAgent: true,
    title: preview
      ? "Preview routing changes"
      : "Apply reviewed routing changes",
    description: preview
      ? "Manager only. Propose incremental changes without saving. Review diff, overlaps, warnings and changed decisions before operation_patch."
      : "Manager only. Revalidate and apply the same changes and revision with the reviewed previewId. Reload on conflicts.",
    hints: preview ? READS : SETS,
    ...(preview && {
      output: record({
        diff: list(anything),
        previewId: { schema: { type: "string" } },
        warnings: list(anything),
      }),
    }),
    inputSchema: {
      type: "object",
      properties: {
        revision: { type: "integer", minimum: 0 },
        changes: edits,
        ...(!preview && { previewId: { type: "string" } }),
      },
      required: preview
        ? ["revision", "changes"]
        : ["revision", "changes", "previewId"],
      additionalProperties: false,
    },
    run: async (raw, { operation, access }) => {
      if (!operation) throw new BadRequestError("Routing unavailable");
      const input = preview
        ? patch.parse(raw)
        : patch.extend({ previewId: z.string().length(24) }).parse(raw);
      const { config } = (await operation({
        action: "get",
        projection: "config",
        includeTraces: false,
      })) as { config: OperationConfig };
      const { next, diff } = modify(config, input);
      const result = (await operation({
        action: "simulate",
        config: next,
      })) as {
        warnings: unknown[];
        overlaps: unknown[];
        sample: { changed: boolean }[];
      };
      // Compare the reviewed config and conflict set, not the constantly moving event sample.
      const previewId = fingerprint([
        access.accountId,
        access.tokenId,
        next,
        result.warnings,
        result.overlaps,
      ]);
      if (preview)
        return wholeUntrusted({
          previewId,
          diff,
          warnings: result.warnings,
          overlaps: result.overlaps,
          sampled: result.sample.length,
          changed: result.sample.filter((r) => r.changed),
        });
      if (!("previewId" in input) || input.previewId !== previewId)
        throw new ConflictError(
          "The proposed rules or conflicts changed. Preview again.",
        );
      const updated = (await operation({
        action: "apply",
        config: next,
      })) as OperationConfig;
      return wholeUntrusted({ revision: updated.revision, diff });
    },
  });
}
operationTools.push({
  name: "operation_history",
  requiresAgent: true,
  readOnly: true,
  hints: READS,
  title: "Explain routing decisions",
  description:
    "Manager only. Trace a source event or work, or list the 50 latest decisions with candidates, reasons, owner, receipts and action outcomes. Use next as cursor.",
  output: record({ traces: list(anything) }),
  inputSchema: {
    type: "object",
    properties: { eventId: idSchema, workId: idSchema, cursor: idSchema },
    additionalProperties: false,
  },
  run: async (raw, { operation }) => {
    if (!operation) throw new BadRequestError("Routing unavailable");
    const id = z.string().uuid().optional();
    const filter = z
      .object({ eventId: id, workId: id, cursor: id })
      .strict()
      .parse(raw);
    const { traces, next } = (await operation({
      action: "get",
      projection: "history",
      ...filter,
    })) as { traces: unknown[]; next?: string };
    return wholeUntrusted({ traces, ...(next && { next }) });
  },
});
