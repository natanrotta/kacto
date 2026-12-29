import { z } from "zod";
import {
  AGENT_COLOR_COUNT,
  AGENT_EVENT_TYPES,
  AI_ACTION_KIND_KEYS,
  AI_ACTION_MODES,
  MAX_AGENT_INSTRUCTIONS,
  MAX_AGENT_NAME_LENGTH,
} from "@pingo/shared-types";
import {
  ReceiverSecretSchema,
  WebhookUrlSchema,
} from "@modules/devices/application/dto/device.dto";
import { toRawText } from "@shared/util/raw-text";

export const agentNameField = z
  .string()
  .trim()
  .min(1)
  .max(MAX_AGENT_NAME_LENGTH);
const color = z
  .number()
  .int()
  .min(0)
  .max(AGENT_COLOR_COUNT - 1);
// Only the actions that are sent change; an unknown action is refused.
const policy = z.record(z.enum(AI_ACTION_KIND_KEYS), z.enum(AI_ACTION_MODES));
const responseWebhookUrl = WebhookUrlSchema.nullable();
// Only the types that are sent change, as in the policy.
const hears = z.record(z.enum(AGENT_EVENT_TYPES), z.boolean());
/** More than the pipelines, or the devices, an account has any use for. */
const MAX_CHOSEN = 100;
const chosen = z
  .array(z.string().uuid())
  .max(MAX_CHOSEN)
  .transform((ids) => [...new Set(ids)]);
export const agentReachField = z
  .object({
    unassigned: z.boolean(),
    pipelineIds: chosen,
    deviceIds: chosen,
  })
  .strict();
/** What a person does not see and a model reads (marks that reorder text,
 *  characters with no width, Unicode tags and the spare variation selectors): a
 *  pasted text could hide an order in them. What joins an emoji stays, so this
 *  makes it harder, not impossible; the flags written with tags (England,
 *  Scotland, Wales) become a plain one. */
const HIDDEN_MARKS =
  /[\u034f\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb\u{e0000}-\u{e01ef}]/gu;
// Blank is none.
const instructions = z
  .string()
  .transform((value) => toRawText(value).replace(HIDDEN_MARKS, "").trim())
  .pipe(z.string().max(MAX_AGENT_INSTRUCTIONS))
  .transform((value) => value || null)
  .nullable();

// A write-only key must always be paired with its explicit destination.
const hasDestination = (input: {
  responseWebhookUrl?: string | null;
  responseWebhookReceiverSecret?: string;
}) => !input.responseWebhookReceiverSecret || !!input.responseWebhookUrl;
const missingDestination = {
  path: ["responseWebhookUrl"],
  message: "A receiver secret requires a webhook URL",
};

export const CreateAgentDTOSchema = z
  .object({
    name: agentNameField,
    color,
    active: z.boolean().default(true),
    policy: policy.default({}),
    responseWebhookUrl: responseWebhookUrl.default(null),
    responseWebhookReceiverSecret: ReceiverSecretSchema.optional(),
    hears: hears.optional(),
    reach: agentReachField.optional(),
    confirmsDone: z.boolean().optional(),
    instructions: instructions.optional(),
  })
  .strict()
  .refine(hasDestination, missingDestination);

export type CreateAgentDTO = z.infer<typeof CreateAgentDTOSchema>;

export const UpdateAgentDTOSchema = z
  .object({
    name: agentNameField.optional(),
    color: color.optional(),
    active: z.boolean().optional(),
    policy: policy.optional(),
    responseWebhookUrl: responseWebhookUrl.optional(),
    responseWebhookReceiverSecret: ReceiverSecretSchema.optional(),
    hears: hears.optional(),
    reach: agentReachField.optional(),
    queuePaused: z.boolean().optional(),
    confirmsDone: z.boolean().optional(),
    instructions: instructions.optional(),
  })
  .strict()
  .refine(hasDestination, missingDestination)
  .refine((value) => Object.values(value).some((item) => item !== undefined), {
    message: "Nothing to update",
  });

export type UpdateAgentDTO = z.infer<typeof UpdateAgentDTOSchema>;
