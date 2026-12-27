import { z } from "zod";
import { ServiceUnavailableError } from "@shared/error";
import { list, number, record, text } from "./output-schema";
import { readTool } from "./read-tool.builder";
import { untrusted } from "./tool-answer";
import { READS } from "./tool-hints";
import type { WhatsAppTool } from "./whatsapp-tools.service";

const maxLength = 500;

export const KNOWLEDGE_TOOLS: WhatsAppTool[] = [
  readTool({
    name: "knowledge_search",
    title: "Search account documents",
    description:
      "Find up to three passages in this account's knowledge base. Cite the file name and passage number. Hybrid search embeds the query with OpenAI when available, otherwise mode is text. Set semantic to false for local text search only. An empty list means no match.",
    hints: { ...READS, openWorld: true },
    properties: {
      query: {
        type: "string",
        minLength: 1,
        maxLength,
        description: "A question or search terms.",
      },
      semantic: {
        type: "boolean",
        default: true,
        description: "Allow OpenAI to embed the query for vector retrieval.",
      },
    },
    required: ["query"],
    args: z
      .object({
        query: z
          .string()
          .trim()
          .min(1)
          .max(maxLength)
          .refine((q) => !q.includes("\0")),
        semantic: z.boolean().default(true),
      })
      .strict(),
    output: record({
      mode: text,
      references: list(
        record({ fileId: text, name: text, passage: number, excerpt: text }),
      ),
    }),
    run: async ({ query, semantic }, { retrieveKnowledge }) => {
      if (!retrieveKnowledge) throw new ServiceUnavailableError();
      return untrusted(await retrieveKnowledge(query, semantic));
    },
  }),
];
