import { z } from "zod";

export const AdminGoogleSignInSchema = z
  .object({ credential: z.string().min(1).max(4096) })
  .strict();
export type AdminGoogleSignInDTO = z.infer<typeof AdminGoogleSignInSchema>;

export const SupportChallengeSchema = z
  .object({ challengeId: z.string().uuid() })
  .strict();
export type SupportResendDTO = z.infer<typeof SupportChallengeSchema>;

export const SupportVerifySchema = SupportChallengeSchema.extend({
  pin: z.string().regex(/^\d{6}$/),
}).strict();
export type SupportVerifyDTO = z.infer<typeof SupportVerifySchema>;
