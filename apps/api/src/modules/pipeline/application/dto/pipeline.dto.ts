import {
  CARD_FIELDS,
  MAX_CARD_CUSTOM_FIELDS_PER_KIND,
} from "@kacto/shared-types";
import { z } from "zod";
import { pipelineNameField } from "./pipeline-group.dto";

export const CreatePipelineDTOSchema = z
  .object({ name: pipelineNameField, groupId: z.string().uuid().optional() })
  .strict();

export type CreatePipelineDTO = z.infer<typeof CreatePipelineDTOSchema>;

const cardFields = z
  .array(
    z.union([
      z.enum(CARD_FIELDS),
      z
        .string()
        .regex(/^(deal|contact):[a-f0-9-]{36}$/)
        .refine(
          (key) => z.string().uuid().safeParse(key.split(":")[1]).success,
        ),
    ]),
  )
  .max(CARD_FIELDS.length + MAX_CARD_CUSTOM_FIELDS_PER_KIND * 2)
  .refine((keys) => new Set(keys).size === keys.length)
  .refine(
    (keys) =>
      !keys.includes("contactLine") ||
      (!keys.includes("phone") && !keys.includes("email")),
  )
  .refine((keys) =>
    ["contact:", "deal:"].every(
      (prefix) =>
        keys.filter((key) => key.startsWith(prefix)).length <=
        MAX_CARD_CUSTOM_FIELDS_PER_KIND,
    ),
  );

export const UpdatePipelineDTOSchema = z
  .object({
    cardFields: cardFields.optional(),
    name: pipelineNameField.optional(),
    groupId: z.string().uuid().optional(),
  })
  .strict()
  .refine(
    (body) =>
      body.cardFields !== undefined ||
      body.name !== undefined ||
      body.groupId !== undefined,
    {
      message: "Nothing to change",
    },
  );

export type UpdatePipelineDTO = z.infer<typeof UpdatePipelineDTOSchema>;
