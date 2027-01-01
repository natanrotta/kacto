import { z } from "zod";
import {
  ADMIN_SEARCH_MAX_LENGTH,
  type AdminSiteLeadSearchDTO,
} from "@kacto/shared-types";
import { NumberedPageSchema } from "@shared/dto/common.dto";

/** A body, not a query string: a search is a name, an e-mail or a phone. */
export const ListSiteLeadsSchema = NumberedPageSchema.extend({
  search: z
    .string()
    .trim()
    .max(ADMIN_SEARCH_MAX_LENGTH)
    .refine((value) => !value.includes("\0"))
    .transform((term) => term || undefined)
    .optional(),
}).strict() satisfies z.ZodType<
  Required<Pick<AdminSiteLeadSearchDTO, "page" | "limit">> &
    Pick<AdminSiteLeadSearchDTO, "search">,
  z.ZodTypeDef,
  unknown
>;

export type ListSiteLeadsDTO = z.infer<typeof ListSiteLeadsSchema>;
