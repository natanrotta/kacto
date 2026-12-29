import { z } from "zod";
import { DEVICE_WEBHOOK_HOOKS } from "@kacto/shared-types";

export type { TestWebhookResponseDTO } from "@kacto/shared-types";

export const TestWebhookDTOSchema = z
  .object({ hook: z.enum(DEVICE_WEBHOOK_HOOKS) })
  .strict();

export type TestWebhookDTO = z.infer<typeof TestWebhookDTOSchema>;
