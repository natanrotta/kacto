import { z } from "zod";
import { MAX_PIPELINE_NAME_LENGTH, TAG_COLORS } from "@kacto/shared-types";

export const pipelineNameField = z
  .string()
  .trim()
  .min(1)
  .max(MAX_PIPELINE_NAME_LENGTH);

// Unicode's RGI set includes complete flags, skin tones and joined emoji.
const groupEmoji = z.string().regex(new RegExp("^\\p{RGI_Emoji}$", "v"));

export const CreatePipelineGroupDTOSchema = z
  .object({
    name: pipelineNameField,
    color: z.enum(TAG_COLORS),
    emoji: groupEmoji,
  })
  .strict();

export type CreatePipelineGroupDTO = z.infer<
  typeof CreatePipelineGroupDTOSchema
>;

export const UpdatePipelineGroupDTOSchema = z
  .object({
    name: pipelineNameField.optional(),
    color: z.enum(TAG_COLORS).optional(),
    emoji: groupEmoji.optional(),
  })
  .strict()
  .refine((body) => Object.values(body).some((value) => value !== undefined), {
    message: "Nothing to change",
  });

export type UpdatePipelineGroupDTO = z.infer<
  typeof UpdatePipelineGroupDTOSchema
>;
