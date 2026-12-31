import { z } from "zod";
import { optionalEnv } from "./primitives";

export const redisSchema = z.object({
  BULK_PREPARATION_INTERVAL_MS: z.coerce
    .number()
    .int()
    .min(10)
    .max(1000)
    .optional(),
  BULK_TURN_INTERVAL_MS: z.coerce.number().int().min(10).max(1000).default(120),
  BULK_REDIS_URL: optionalEnv(z.string().url()),
  CONTEXT_REDIS_HOST: optionalEnv(z.string().trim().min(1)),
  CONTEXT_REDIS_PORT: z.coerce
    .number()
    .int()
    .positive()
    .max(65535)
    .default(6379),
  REDIS_HOST: z.string().default("localhost"),
  REDIS_PORT: z.coerce.number().default(6379),
  REDIS_PASSWORD: z.string().optional(),
  REDIS_DB: z.coerce.number().default(0),
});
