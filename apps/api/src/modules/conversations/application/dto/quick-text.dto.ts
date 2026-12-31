import { z } from "zod";
import { QUICK_TEXT_LIMITS, QUICK_TEXT_SHORTCUT } from "@kacto/shared-types";

export const QuickTextSchema = z
  .object({
    title: z.string().trim().min(1).max(QUICK_TEXT_LIMITS.title),
    shortcut: z
      .string()
      .trim()
      .max(QUICK_TEXT_LIMITS.shortcut)
      .regex(QUICK_TEXT_SHORTCUT),
    body: z.string().trim().min(1).max(QUICK_TEXT_LIMITS.body),
  })
  .strict();
