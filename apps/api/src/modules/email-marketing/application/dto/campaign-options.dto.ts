import {
  INFINITE_PAGE_SIZE,
  PICKER_SEARCH_MAX_LENGTH,
} from "@pingo/shared-types";
import { z } from "zod";

const position = z
  .object({ at: z.string().datetime(), id: z.string().uuid() })
  .strict();
export const campaignOptionsQuery = z
  .object({
    search: z.string().trim().max(PICKER_SEARCH_MAX_LENGTH).optional(),
    cursor: position.optional(),
    ids: z
      .array(z.string().regex(/^[\w-]{1,64}$/))
      .min(1)
      .max(100)
      .optional(),
    limit: z.number().int().min(1).max(INFINITE_PAGE_SIZE).optional(),
  })
  .strict()
  .refine((q) => !q.ids || (!q.cursor && !q.search && !q.limit));

export type CampaignOptionsQuery = z.infer<typeof campaignOptionsQuery>;
