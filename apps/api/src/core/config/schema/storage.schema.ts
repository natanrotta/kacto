import { z } from "zod";
import { optionalEnv } from "./primitives";

// All blank disables file storage. An incomplete configuration is a deploy error.
export const storageSchema = z.object({
  R2_ACCOUNT_ID: optionalEnv(z.string().regex(/^[a-f0-9]{32}$/)),
  R2_BUCKET: optionalEnv(z.string().regex(/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/)),
  R2_ACCESS_KEY_ID: optionalEnv(z.string().trim().min(1)),
  R2_SECRET_ACCESS_KEY: optionalEnv(z.string().trim().min(1)),
});

export const refineStorage = (
  cfg: z.infer<typeof storageSchema>,
  ctx: z.RefinementCtx,
): void => {
  const keys = storageSchema.keyof().options;
  if (!keys.some((key) => cfg[key])) return;
  for (const key of keys) {
    if (!cfg[key]) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [key],
        message: `${key} is required when configuring Cloudflare R2`,
      });
    }
  }
};
