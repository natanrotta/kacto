import { z } from "zod";

// Redis read-aside caches (pure optimization; fail-open).
export const cacheSchema = z.object({
  // Entity data only. Identity and session state are read from PostgreSQL.
  CACHE_ENTITY_TTL_SECONDS: z.coerce.number().int().positive().default(60),
  // Interval between token usage stamps. Never grants access.
  CACHE_API_TOKEN_TTL_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .max(300)
    .default(60),
});
