import { z } from "zod";

export type { HistorySyncDTO } from "@kacto/shared-types";

/** `GET /history-syncs?active=true`: only the QUEUED and RUNNING ones. */
export const ListHistorySyncsQuerySchema = z
  .object({
    active: z
      .enum(["true", "false"])
      .optional()
      .transform((value) => value === "true"),
  })
  .strict();

export type ListHistorySyncsDTO = z.infer<typeof ListHistorySyncsQuerySchema>;
