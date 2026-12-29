import { HOME_MAX_DAYS, HOME_WAIT_DAYS } from "@kacto/shared-types";
import { z } from "zod";
import { timeZone } from "@shared/dto/time-zone";

const id = z.string().uuid();
const day = z
  .string()
  .date()
  .refine((value) => value >= "0001-01-01");

export const HomeQuerySchema = z
  .object({
    timeZone,
    from: day.optional(),
    to: day.optional(),
    pipelineId: id.optional(),
    stageId: id.optional(),
    assignee: z.union([id, z.literal("none")]).optional(),
    minDays: z.enum(HOME_WAIT_DAYS).optional(),
    agentId: id.optional(),
  })
  .refine(({ from, to }) => {
    if (!from || !to) return !from && !to;
    return (
      from <= to &&
      Date.parse(to) - Date.parse(from) < HOME_MAX_DAYS * 86_400_000
    );
  });

export type HomeQuery = z.infer<typeof HomeQuerySchema>;
