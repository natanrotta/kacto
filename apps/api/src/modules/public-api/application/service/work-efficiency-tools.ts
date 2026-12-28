import { z } from "zod";
import { BadRequestError } from "@shared/error";
import { anything, list, record, text, number } from "./output-schema";
import { READS, SETS } from "./tool-hints";
import { plain, wholeUntrusted } from "./tool-answer";
import type { WhatsAppTool, ToolContext } from "./whatsapp-tools.service";

const id = z.string().uuid();
const tokens = z.number().int().min(0).max(1_000_000_000);
const usage = z
  .object({
    workId: id,
    requestId: z.string().regex(/^[a-zA-Z0-9_.:-]{1,128}$/),
    inputTokens: tokens,
    outputTokens: tokens,
  })
  .strict();
const period = z
  .object({
    agentId: id.optional(),
    from: z.string().datetime({ offset: true }),
    to: z.string().datetime({ offset: true }),
  })
  .strict()
  .refine(({ from, to }) => {
    const ms = Date.parse(to) - Date.parse(from);
    return ms > 0 && ms <= 31 * 86400000;
  }, "Use a positive interval of at most 31 days");
export type UsageCommand =
  | ({ type: "record" } & z.infer<typeof usage>)
  | { type: "evaluate"; workId: string }
  | ({ type: "report" } & z.infer<typeof period>);
function run({ usage }: ToolContext, command: UsageCommand) {
  if (!usage) throw new BadRequestError("Work metrics unavailable");
  return usage(command);
}
const workId = { type: "string", format: "uuid" };
const count = { type: "integer", minimum: 0, maximum: 1_000_000_000 };
const date = { type: "string", format: "date-time" };
export const efficiencyTools: WhatsAppTool[] = [
  {
    name: "work_record_usage",
    title: "Record actual model token counts",
    description:
      "Executor only. Submit provider-reported input and output tokens for one model request for your work. Reuse the same opaque requestId on retries. Never guess token counts or send prompts.",
    readOnly: false,
    requiresAgent: true,
    hints: SETS,
    inputSchema: {
      type: "object",
      properties: {
        workId,
        requestId: { type: "string", pattern: "^[a-zA-Z0-9_.:-]{1,128}$" },
        inputTokens: count,
        outputTokens: count,
      },
      required: ["workId", "requestId", "inputTokens", "outputTokens"],
      additionalProperties: false,
    },
    run: async (raw, ctx) =>
      plain(await run(ctx, { type: "record", ...usage.parse(raw) })),
  },
  {
    name: "work_evaluation",
    title: "Evaluate one work",
    description:
      "Check delivery, confirmation, action outcomes and signs requiring review. Model usage is reported by the executor. MCP estimates are separate and must never be added to it.",
    readOnly: true,
    requiresAgent: true,
    hints: READS,
    inputSchema: {
      type: "object",
      properties: { workId },
      required: ["workId"],
      additionalProperties: false,
    },
    output: record({
      workId: text,
      signals: list(text),
      mcp: record({ calls: number, errors: number, estimatedTokens: number }),
      reported: anything,
    }),
    run: async (raw, ctx) =>
      plain(
        await run(ctx, {
          type: "evaluate",
          ...z.object({ workId: id }).strict().parse(raw),
        }),
      ),
  },
  {
    name: "reports_efficiency",
    title: "Agent efficiency by work creation time",
    description:
      "Per authorized agent. Up to 31 days from inclusive to exclusive. Compare confirmed work, retries, errors, time to confirmation and usage coverage. Estimates and reported usage are independent. These are operational signals, not sales or satisfaction scores.",
    readOnly: true,
    hints: READS,
    inputSchema: {
      type: "object",
      properties: { agentId: workId, from: date, to: date },
      required: ["from", "to"],
      additionalProperties: false,
    },
    output: record({ agents: list(anything), from: text, to: text }),
    run: async (raw, ctx) =>
      wholeUntrusted(await run(ctx, { type: "report", ...period.parse(raw) })),
  },
];
