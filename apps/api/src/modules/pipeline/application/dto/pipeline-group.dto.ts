import { SingleEmojiSchema } from "@shared/dto/common.dto";
import { z } from "zod";
import { MAX_PIPELINE_NAME_LENGTH, TAG_COLORS } from "@kacto/shared-types";

export const pipelineNameField = z
  .string()
  .trim()
  .min(1)
  .max(MAX_PIPELINE_NAME_LENGTH);

export const CreatePipelineGroupDTOSchema = z
  .object({
    name: pipelineNameField,
    color: z.enum(TAG_COLORS),
    emoji: SingleEmojiSchema,
  })
  .strict();

export type CreatePipelineGroupDTO = z.infer<
  typeof CreatePipelineGroupDTOSchema
>;

export const UpdatePipelineGroupDTOSchema = z
  .object({
    name: pipelineNameField.optional(),
    color: z.enum(TAG_COLORS).optional(),
    emoji: SingleEmojiSchema.optional(),
  })
  .strict()
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: "Nothing to change",
  });

export type UpdatePipelineGroupDTO = z.infer<
  typeof UpdatePipelineGroupDTOSchema
>;
