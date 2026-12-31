import { z } from "zod";
import { TRASH_ENTITIES } from "@kacto/shared-types";
import { PickerPageQuerySchema } from "@shared/dto/common.dto";

const instant = z
  .string()
  .datetime({ offset: true })
  .refine((value) => Number.isFinite(Date.parse(value)));

export const TrashListSchema = PickerPageQuerySchema.pick({ search: true })
  .extend({
    entity: z.enum(TRASH_ENTITIES),
    cursor: z.string().min(1).max(160).optional(),
    from: instant.optional(),
    to: instant.optional(),
  })
  .strict()
  .refine(
    ({ from, to }) => !from || !to || Date.parse(from) <= Date.parse(to),
    { path: ["to"] },
  );
