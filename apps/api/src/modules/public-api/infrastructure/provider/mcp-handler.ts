import { ContextService } from "../../application/service/context.service";
import { container } from "tsyringe";
import { RetrieveKnowledgeUseCase } from "@modules/ai/application/use-case/retrieve-knowledge.use-case";
import { operationRequest } from "@modules/ai-actions/infrastructure/repository/operation.repository";
import { localSimulatorTools } from "./local-simulator";
import type { McpProfile } from "@pingo/shared-types";
import { inProfile } from "../../application/service/mcp-profile";
import { allowsTool } from "../../application/service/tool-features";
import {
  createMcpHandler,
  fromJsonSchema,
  type McpHttpHandler,
  McpServer,
} from "@modelcontextprotocol/server";
import { ZodError } from "zod";
import type { ApiAccess } from "@modules/account/domain/entity/api-token.entity";
import type { Agent } from "@modules/ai-actions/domain/entity/agent.entity";
import {
  MCP_PROMPTS,
  type McpPrompt,
} from "@modules/public-api/application/service/mcp-prompts";
import type { ToolContent } from "@modules/public-api/application/service/tool-answer";
import {
  canReserveWaiting,
  type WhatsAppTool,
} from "@modules/public-api/application/service/whatsapp-tools.service";
import {
  instructionsFor,
  MCP_TOOLS as TOOLS,
} from "@modules/public-api/application/service/mcp-catalog";
import { answerSchema } from "@modules/public-api/application/service/output-schema";
import type { ILoggerProvider } from "@shared/provider/logger-provider.interface";
import { AppError } from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";
import { i18n } from "@shared/i18n";

/** Who an MCP request is: the token's account and, on an agent's URL, the agent. */
export interface McpIdentity {
  profile?: McpProfile;
  access: ApiAccess;
  agent: Agent | null;
}

interface ToolResult {
  // The SDK's result type is open to extra fields.
  [key: string]: unknown;
  content: ToolContent[];
  /** The same answer as data. The SDK checks it against `outputSchema`. */
  structuredContent?: Record<string, unknown>;
  isError?: boolean;
}

const failed = (text: string): ToolResult => ({
  content: [{ type: "text", text }],
  isError: true,
});

/** The answer as the protocol carries it: text for every client, and as data
 *  for the ones that read it so. */
function resultOf(answer: ToolContent[]): ToolResult {
  let data: Record<string, unknown> | undefined;
  const content = answer.map((part): ToolContent => {
    if (part.type !== "text") return part;
    const { structured, ...text } = part;
    if (structured) data = { ...structured };
    return text;
  });
  return { content, ...(data && { structuredContent: data }) };
}

/** Runs a tool. Errors go back as text the model can act on. */
export async function runTool(
  tool: WhatsAppTool,
  args: unknown,
  { access, agent, profile }: McpIdentity,
  signal: AbortSignal,
  logger: ILoggerProvider,
): Promise<ToolResult> {
  try {
    if (!inProfile(profile, tool.name))
      return failed("Unavailable in this MCP profile");
    // Already filtered by `registerTool`. Checked again, where the call is made.
    if (
      access.features &&
      !allowsTool(access.features, tool.name, tool.readOnly)
    )
      return failed("Module unavailable");
    if ((!tool.readOnly || tool.requiresAgent) && !agent) {
      return failed(
        `${ErrorCodes.AGENT_REQUIRED}: ${i18n.t(`errors:${ErrorCodes.AGENT_REQUIRED}`, { lng: "en" })}`,
      );
    }
    return resultOf(
      await tool.run(args, {
        access,
        agent,
        signal,
        compactContext: profile === "agent",
        contextService: () => container.resolve(ContextService),
        retrieveKnowledge: (query, semantic) =>
          container
            .resolve(RetrieveKnowledgeUseCase)
            .execute(access.accountId, query, semantic),
        ...(tool.name.startsWith("operation_") && {
          operation: (command) =>
            operationRequest(
              {
                accountId: access.accountId,
                tokenId: access.tokenId,
                features: access.features ?? [],
              },
              command,
            ),
        }),
      }),
    );
  } catch (error) {
    if (error instanceof ZodError) {
      const problems = error.issues.map(
        ({ path, message }) => `${path.join(".") || "arguments"}: ${message}`,
      );
      return failed(`Invalid arguments. ${problems.join("; ")}`);
    }
    if (error instanceof AppError && error.isOperational) {
      // A bad request explains itself; the rest has a message per code.
      const message =
        error.statusCode === 400
          ? error.message
          : i18n.t(`errors:${error.code}`, { lng: "en" });
      return failed(`${error.code}: ${message}`);
    }
    logger.error(
      {
        tool: tool.name,
        tokenId: access.tokenId,
        agentId: agent?.id,
        kind: error instanceof Error ? error.name : "unknown",
      },
      "mcp tool failed",
    );
    return failed("Something went wrong in Pingo. Try again in a moment.");
  }
}

/**
 * The MCP endpoint, without state: every request is complete and builds its own
 * server. The profile narrows the catalog. A URL without an agent gets only
 * the ones that read. It serves the 2026-07-28
 * revision and, on the same URL, the clients that still use the 2025 ones.
 *
 * `authInfo` must come from the token middleware and the controller: the SDK
 * does not check it.
 */
export function createWhatsAppMcpHandler(
  logger: ILoggerProvider,
): McpHttpHandler {
  const tools = [...TOOLS, ...localSimulatorTools()];
  return createMcpHandler(
    ({ authInfo }) => {
      const identity = authInfo?.extra?.["identity"] as McpIdentity | undefined;
      const offered = identity
        ? tools.filter(
            (tool) =>
              inProfile(identity.profile, tool.name) &&
              (identity.agent || (tool.readOnly && !tool.requiresAgent)) &&
              (!identity.access.features ||
                allowsTool(identity.access.features, tool.name, tool.readOnly)),
          )
        : [];
      const names = new Set(offered.map((t) => t.name));
      const server = new McpServer(
        { name: "pingo", title: "Pingo", version: "1.0.0" },
        {
          instructions: [
            identity?.profile &&
              identity.profile !== "full" &&
              `Catalog profile: ${identity.profile}.`,
            identity?.agent &&
              !offered.some((tool) => !tool.readOnly) &&
              "Read-only tools. Do not take work or change records.",
            instructionsFor(names, !!identity?.agent),
          ]
            .filter(Boolean)
            .join(" "),
        },
      );
      if (!identity) return server;
      for (const tool of offered) register(server, tool, identity);
      // A ready command is offered only where every tool it names is.
      for (const prompt of MCP_PROMPTS) {
        if (prompt.tools.every((name) => names.has(name))) {
          registerPrompt(server, prompt);
        }
      }
      return server;
    },
    {
      // Not the message: it can repeat part of the request.
      onerror: (error) =>
        logger.warn({ kind: error.name }, "mcp request rejected"),
    },
  );

  function registerPrompt(server: McpServer, prompt: McpPrompt): void {
    const config = { title: prompt.title, description: prompt.description };
    if (!prompt.argsSchema) {
      server.registerPrompt(prompt.name, config, () => prompt.get());
      return;
    }
    server.registerPrompt(
      prompt.name,
      {
        ...config,
        argsSchema: fromJsonSchema<Record<string, unknown>>(
          prompt.argsSchema as Parameters<typeof fromJsonSchema>[0],
        ),
      },
      (args) => prompt.get(args),
    );
  }

  function register(
    server: McpServer,
    tool: WhatsAppTool,
    identity: McpIdentity,
  ): void {
    const reserves =
      tool.name === "chats_waiting" &&
      (canReserveWaiting(identity, "only") ||
        canReserveWaiting(identity, "exclude"));
    const required =
      !identity.agent &&
      (tool.name === "agents_get"
        ? "key"
        : tool.name === "scheduled_messages_list"
          ? "chatJid"
          : undefined);
    const inputSchema = required
      ? { ...tool.inputSchema, required: [required] }
      : tool.inputSchema;
    server.registerTool(
      tool.name,
      {
        title: tool.title,
        description: tool.description,
        inputSchema: fromJsonSchema<Record<string, unknown>>(
          inputSchema as Parameters<typeof fromJsonSchema>[0],
        ),
        ...(tool.output && {
          outputSchema: fromJsonSchema<Record<string, unknown>>(
            answerSchema(tool.output) as Parameters<typeof fromJsonSchema>[0],
          ),
        }),
        annotations: {
          title: tool.title,
          readOnlyHint: tool.readOnly && !reserves,
          destructiveHint: tool.hints.destructive,
          idempotentHint: tool.hints.idempotent && !reserves,
          openWorldHint: tool.hints.openWorld,
        },
      },
      (args, context) =>
        runTool(tool, args, identity, context.mcpReq.signal, logger),
    );
  }
}
