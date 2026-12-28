import { z } from "zod";
import { knowledgeQuerySchema } from "./mcp-knowledge.dto";

const id = z
  .string()
  .trim()
  .min(1)
  .max(200)
  .refine((value) => !value.includes("\0"));
const refs = {
  dealId: id.optional(),
  contactId: id.optional(),
  chatId: id.optional(),
};
export const blocks = [
  "contact.profile",
  "contact.tags",
  "contact.fields",
  "contact.deals",
  "contact.history",
  "deal.state",
  "deal.tags",
  "deal.fields",
  "deal.notes",
  "chat.recent",
  "chat.scheduled",
  "campaigns",
  "pending",
  "memory",
] as const;
export type Block = (typeof blocks)[number];
const selected = z.array(id).min(1).max(30);
const selectors = {
  afterFieldId: id.optional(),
  templates: selected.optional(),
  fields: selected.optional(),
};
const versions = z
  .record(z.enum(blocks), z.string().regex(/^[a-f0-9]{24}$/))
  .refine((v) => Object.keys(v).length > 0);
const oneSubject = (args: {
  dealId?: string;
  contactId?: string;
  chatId?: string;
}) => [args.dealId, args.contactId, args.chatId].filter(Boolean).length === 1;
const message = "Pass one of dealId, contactId or chatId";
export const ContextGetArgsSchema = z
  .object({
    ...refs,
    workId: z.string().uuid().optional(),
    actions: z.boolean().optional(),
    ...selectors,
    view: z.enum(["compact", "full", "available"]).optional(),
    include: z.array(z.enum(blocks)).min(1).max(blocks.length).optional(),
    since: versions.optional(),
    knowledgeQuery: knowledgeQuerySchema.optional(),
  })
  .strict()
  .refine(
    (a) =>
      a.workId
        ? !a.chatId && !a.dealId && !a.contactId && a.view !== "full"
        : oneSubject(a) && !a.actions,
    {
      message:
        "Pass exactly one of workId, dealId, contactId or chatId. actions requires workId. Work reads support compact or available.",
    },
  )
  .refine(
    (a) =>
      a.view !== "full" ||
      !(a.include || a.afterFieldId || a.fields || a.templates || a.since),
    { message: "Use compact for selective or incremental reads." },
  )
  .refine(
    (a) =>
      a.view !== "available" ||
      !(
        a.include ||
        a.afterFieldId ||
        a.fields ||
        a.templates ||
        a.since ||
        a.knowledgeQuery
      ),
    { message: "Discovery only accepts a subject." },
  );
export type ContextGetArgs = z.infer<typeof ContextGetArgsSchema>;
export const ContextConditionSchema = z
  .object({ ...refs, ...selectors, versions })
  .strict()
  .refine(oneSubject, { message });
export type ContextCondition = z.infer<typeof ContextConditionSchema>;

const idList = {
  type: "array",
  items: { type: "string" },
  minItems: 1,
  maxItems: 30,
};
const versionMap = { type: "object", additionalProperties: { type: "string" } };
const filters = {
  afterFieldId: {
    type: "string",
    description:
      "Continue a fields block after the returned nextFieldId. Keep the same filters.",
  },
  templates: { ...idList, description: "Template IDs from discovery." },
  fields: {
    ...idList,
    description: "Only these field IDs, including cleared values.",
  },
};
export const contextProperties = {
  workId: {
    type: "string",
    format: "uuid",
    description:
      "Read your assigned chat, deal or contact directly. Use instead of a subject ID.",
  },
  actions: {
    type: "boolean",
    description:
      "With workId only. Return current permitted actions on this subject, policy modes and valid stage choices. Revalidated on write.",
  },
  ...filters,
  view: {
    type: "string",
    enum: ["compact", "available", "full"],
    description:
      "Compact defaults to the current subject. Available lists blocks and template IDs. Full reads the legacy overview.",
  },
  include: {
    type: "array",
    items: { type: "string", enum: blocks },
    minItems: 1,
    maxItems: blocks.length,
    description:
      "Only load these blocks. deal.* requires dealId and chat.* requires chatId.",
  },
  since: {
    ...versionMap,
    description:
      "Previous versions for this same request, only if you still have the corresponding data. Replace each returned block.",
  },
};
export const conditionProperty = {
  type: "object",
  description:
    "Optional freshness check. Copy the context subject, filters and relevant versions from context_get.",
  properties: {
    dealId: { type: "string" },
    chatId: { type: "string" },
    contactId: { type: "string" },
    ...filters,
    versions: versionMap,
  },
  required: ["versions"],
  additionalProperties: false,
};
