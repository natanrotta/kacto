import { PickerPageQuerySchema } from "@shared/dto/common.dto";
import { z } from "zod";

/** `GET /official/templates?deviceId=`: every official device, or the WABA of one. */
export const ListAccountTemplatesQuerySchema = PickerPageQuerySchema.extend({
  deviceId: z.string().uuid().optional(),
  category: z.enum(["UTILITY", "MARKETING", "AUTHENTICATION"]).optional(),
  status: z.enum(["approved", "pending", "rejected", "paused"]).optional(),
  language: z.string().min(1).max(80).optional(),
}).strict();

/** `POST /official/templates/sync`. */
export const SyncAccountTemplatesDTOSchema = z
  .object({ deviceId: z.string().uuid().optional() })
  .strict();

export type ListAccountTemplatesQuery = z.infer<
  typeof ListAccountTemplatesQuerySchema
>;

export const DeviceTemplatesQuerySchema = PickerPageQuerySchema.extend({
  id: z.string().uuid().optional(),
  approved: z.enum(["true", "false"]).optional(),
}).refine((query) => !query.id || !query.cursor, {
  path: ["id"],
  message: "Choose an ID or a cursor",
});
