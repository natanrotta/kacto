import { z } from "zod";
import { ServiceUnavailableError } from "@shared/error";
import {
  knowledgeQueryProperty,
  knowledgeQuerySchema,
} from "../dto/mcp-knowledge.dto";
import { list, number, record, text } from "./output-schema";
import { readTool } from "./read-tool.builder";
import { untrusted } from "./tool-answer";
import { READS } from "./tool-hints";
import type { ToolContext, WhatsAppTool } from "./whatsapp-tools.service";

export const knowledgeOutput = record({
  mode: text,
  references: list(
    record({ fileId: text, name: text, passage: number, excerpt: text }),
  ),
});

export async function lookupKnowledge(
  { retrieveKnowledge }: ToolContext,
  query: string,
  semantic: boolean,
) {
  if (!retrieveKnowledge) throw new ServiceUnavailableError();
  return retrieveKnowledge(query, semantic);
}

export const KNOWLEDGE_TOOLS: WhatsAppTool[] = [
  readTool({
    name: "knowledge_search",
    title: "Search account documents",
    description:
      "Find up to three passages in this account's knowledge base. Cite the file name and passage number. Hybrid search embeds the query with OpenAI when available, otherwise mode is text. Set semantic to false for local text search only. An empty list means no match.",
    hints: { ...READS, openWorld: true },
    properties: {
      query: knowledgeQueryProperty,
      semantic: {
        type: "boolean",
        default: true,
        description: "Allow OpenAI to embed the query for vector retrieval.",
      },
    },
    required: ["query"],
    args: z
      .object({
        query: knowledgeQuerySchema,
        semantic: z.boolean().default(true),
      })
      .strict(),
    output: knowledgeOutput,
    run: async ({ query, semantic }, context) =>
      untrusted(await lookupKnowledge(context, query, semantic)),
  }),
];
