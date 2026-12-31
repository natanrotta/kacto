import { z } from "zod";
import {
  PAGE_SIZE,
  MAX_NUMBERED_PAGE_SIZE,
  PICKER_SEARCH_MAX_LENGTH,
  PICKER_PAGE_SIZE,
} from "@kacto/shared-types";

/**
 * Request schemas every module shares. No custom messages on purpose: a
 * schema-level message overrides the per-request `errorMap`, which is what
 * localizes validation errors (`validate-request.middleware.ts`) — plain
 * checks are the only way the `validation:string.uuid` translation applies.
 */

/** `/:id` route param — a UUID. */
export const UuidParamSchema = z.object({
  id: z.string().uuid(),
});

export type UuidParam = z.infer<typeof UuidParamSchema>;

/** The query of a picker's list (`GET ?search&cursor&limit`): a piece of the
 *  label (blank is none), the `nextCursor` of the previous page, 1–20 items
 *  (`PICKER_PAGE_SIZE` when not given). */
export const PickerPageQuerySchema = z
  .object({
    search: z
      .string()
      .trim()
      .max(PICKER_SEARCH_MAX_LENGTH)
      .transform((term) => term || undefined)
      .optional(),
    cursor: z.string().min(1).max(1000).optional(),
    limit: z.coerce
      .number()
      .int()
      .min(1)
      .max(PICKER_PAGE_SIZE)
      .default(PICKER_PAGE_SIZE),
  })
  .strict();

export type PickerPageQuery = z.infer<typeof PickerPageQuerySchema>;

export const CursorLimitSchema = z
  .number()
  .int()
  .positive()
  .max(PAGE_SIZE)
  .default(PAGE_SIZE);
export const NumberedPageSchema = z
  .object({
    page: z.coerce.number().int().positive().max(1000000).default(1),
    limit: z.coerce
      .number()
      .int()
      .positive()
      .max(MAX_NUMBERED_PAGE_SIZE)
      .default(PAGE_SIZE),
  })
  .strict();

export const LegacyPickerPageSchema = PickerPageQuerySchema.extend({
  limit: z.coerce.number().int().positive().max(100).default(PAGE_SIZE),
});

export const AssigneeQuerySchema = PickerPageQuerySchema.omit({ search: true })
  .extend({
    kind: z.enum(["user", "agent"]).optional(),
    id: z.string().uuid().optional(),
  })
  .refine((q) => !q.id || (!!q.kind && !q.cursor), {
    path: ["id"],
    message: "Select a kind and omit cursor when resolving an id",
  });

// Unicode's RGI set includes complete flags, skin tones and joined emoji.
export const SingleEmojiSchema = z
  .string()
  .regex(new RegExp("^\\p{RGI_Emoji}$", "v"));
