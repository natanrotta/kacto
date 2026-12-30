import { z } from "zod";
import {
  SECTOR_MEMBER_LIMIT,
  SECTOR_NAME_LIMIT,
  TAG_COLORS,
} from "@kacto/shared-types";
import {
  PickerPageQuerySchema,
  SingleEmojiSchema,
} from "@shared/dto/common.dto";

export const SectorSchema = z
  .object({
    name: z.string().trim().min(1).max(SECTOR_NAME_LIMIT),
    emoji: SingleEmojiSchema,
    color: z.enum(TAG_COLORS),
    membershipIds: z
      .array(z.string().uuid())
      .max(SECTOR_MEMBER_LIMIT)
      .refine((ids) => new Set(ids).size === ids.length),
  })
  .strict();
export const SetChatSectorSchema = z
  .object({ sectorId: z.string().uuid().nullable() })
  .strict();
export const SectorListSchema = PickerPageQuerySchema.extend({
  id: z.string().uuid().optional(),
  membershipId: z.string().uuid().optional(),
});
