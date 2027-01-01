import { z } from "zod";

// Transactional mail only. Customer campaign keys remain scoped to each account.
export const mailSchema = z.object({
  MILLIONSEND_MAIL_API_KEY: z.string().trim().optional(),
  RESEND_API_KEY: z.string().optional(),
  MAIL_FROM: z.string().default("Kacto CRM <no-reply@example.com>"),
  // Dev-only: reroute all outgoing mail to this address. Ignored in prod.
  MAIL_DEV_REDIRECT_TO: z.string().optional(),
});
