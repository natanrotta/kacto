import { z } from "zod";
import { CursorLimitSchema } from "@shared/dto/common.dto";
import { PAGE_SIZE } from "@kacto/shared-types";
export const cursorTool = {
  properties: {
    cursor: { type: "string", maxLength: 1000 },
    limit: {
      type: "integer",
      minimum: 1,
      maximum: PAGE_SIZE,
      default: PAGE_SIZE,
    },
  },
  args: z
    .object({
      cursor: z.string().min(1).max(1000).optional(),
      limit: CursorLimitSchema,
    })
    .strict(),
} as const;
