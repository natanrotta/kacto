import { z } from "zod";

export const knowledgeQueryProperty = {
  type: "string",
  minLength: 1,
  maxLength: 500,
  description: "A question or search terms. Omit personal data.",
};

export const knowledgeQuerySchema = z
  .string()
  .trim()
  .min(knowledgeQueryProperty.minLength)
  .max(knowledgeQueryProperty.maxLength)
  .refine((query) => !query.includes("\0"));
