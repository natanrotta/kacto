import { z } from "zod";

export const selectedTagsQuery = z
  .object({
    ids: z
      .string()
      .max(6499)
      .regex(/^[\w-]{1,64}(,[\w-]{1,64}){0,99}$/),
  })
  .strict();
