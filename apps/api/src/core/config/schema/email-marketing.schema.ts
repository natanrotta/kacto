import { z } from "zod";

// Campaigns and platform mail use the same endpoint with separate credentials.
export const emailMarketingSchema = z.object({
  MILLIONSEND_API_URL: z.string().url().default("https://api.millionsend.com"),
});

/** Every request to it carries an account's API key. */
export const refineEmailMarketing = (
  cfg: z.infer<typeof emailMarketingSchema> & { NODE_ENV: string },
  ctx: z.RefinementCtx,
): void => {
  if (["local", "test"].includes(cfg.NODE_ENV)) return;
  if (cfg.MILLIONSEND_API_URL.startsWith("https://")) return;
  ctx.addIssue({
    code: z.ZodIssueCode.custom,
    path: ["MILLIONSEND_API_URL"],
    message: "MILLIONSEND_API_URL must use https: it gets every API key",
  });
};
