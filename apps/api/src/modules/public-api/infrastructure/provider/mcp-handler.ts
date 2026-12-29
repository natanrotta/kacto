import {
  CreateAgentUseCase,
  UpdateAgentUseCase,
} from "@modules/ai-actions/application/use-case/agents";
import { measureCall, workUsage } from "./mcp-usage";
import { resolveWorkContext } from "./mcp-work";
import { UnconfirmedActionError } from "@modules/ai-actions/application/use-case/actions/run-agent-action.use-case";
import { ContextService } from "../../application/service/context.service";
import { container } from "tsyringe";
import { RetrieveKnowledgeUseCase } from "@modules/ai/application/use-case/retrieve-knowledge.use-case";
import { ManageOperationUseCase } from "@modules/ai-actions/application/use-case/operations/manage-operation.use-case";
import { localSimulatorTools } from "./local-simulator";
import type { McpProfile } from "@kacto/shared-types";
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
} from "@modules/public-api/infrastructure/provider/mcp-catalog";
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

function failed(
  text: string,
  code = "ACCESS_DENIED",
  args?: unknown,
  transient = false,
): ToolResult {
  const stale = code === "CONTEXT_STALE";
  const versions = (
    args as { ifContext?: { versions?: Record<string, string> } } | null
  )?.ifContext?.versions;
  const retryable = stale || transient;
  return {
    content: [{ type: "text", text }],
    isError: true,
    structuredContent: {
      data: null,
      outcome: code === "INTERNAL_ERROR" ? "unknown" : "blocked",
      code,
      retryable,
      ...(stale && {
        nextAction: "context_get",
        refreshBlocks: Object.keys(versions ?? {}),
      }),
      ...(code === "AGENT_NOT_ASSIGNEE" && { nextAction: "work_events" }),
      ...(code === "INTERNAL_ERROR" && { nextAction: "check_state" }),
    },
  };
}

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
  identity: McpIdentity,
  signal: AbortSignal,
  logger: ILoggerProvider,
): Promise<ToolResult> {
  const answer = await executeTool(tool, args, identity, signal, logger);
  const workId = (args as { workId?: unknown } | null)?.workId;
  if (
    identity.agent &&
    typeof workId === "string" &&
    /^[a-f0-9-]{36}$/i.test(workId) &&
    "workId" in tool.inputSchema.properties &&
    !["work_record_usage", "work_evaluation", "operation_history"].includes(
      tool.name,
    ) &&
    inProfile(identity.profile, tool.name) &&
    (!identity.access.features ||
      allowsTool(identity.access.features, tool.name, tool.readOnly))
  ) {
    try {
      await measureCall(
        identity,
        workId,
        tool.name,
        args,
        answer.content,
        !!answer.isError,
      );
    } catch {
      logger.warn({ tool: tool.name }, "mcp usage unavailable");
    }
  }
  return answer;
}
async function executeTool(
  tool: WhatsAppTool,
  args: unknown,
  { access, agent, profile }: McpIdentity,
  signal: AbortSignal,
  logger: ILoggerProvider,
): Promise<ToolResult> {
  try {
    if (!inProfile(profile, tool.name))
      return failed("Unavailable in this MCP profile", "PROFILE_UNAVAILABLE");
    // Already filtered by `registerTool`. Checked again, where the call is made.
    if (
      access.features &&
      !allowsTool(access.features, tool.name, tool.readOnly)
    )
      return failed("Module unavailable", "MODULE_UNAVAILABLE");
    if ((!tool.readOnly || tool.requiresAgent) && !agent) {
      return failed(
        `${ErrorCodes.AGENT_REQUIRED}: ${i18n.t(`errors:${ErrorCodes.AGENT_REQUIRED}`, { lng: "en" })}`,
        ErrorCodes.AGENT_REQUIRED,
      );
    }
    return resultOf(
      await tool.run(args, {
        access,
        agent,
        signal,
        compactContext: profile === "agent",
        ...([
          "work_record_usage",
          "work_evaluation",
          "reports_efficiency",
        ].includes(tool.name) && {
          usage: (command) => workUsage({ agent, access, profile }, command),
        }),
        ...(tool.name === "context_get" && {
          workContext: (id, actions) =>
            resolveWorkContext({ access, agent, profile }, id, actions),
        }),
        ...(tool.name === "agents_create" && {
          createAgent: (input) =>
            container.resolve(CreateAgentUseCase).execute(input),
        }),
        ...(tool.name === "agents_update" && {
          updateAgent: (input) =>
            container.resolve(UpdateAgentUseCase).execute(input),
        }),
        contextService: () => container.resolve(ContextService),
        retrieveKnowledge: (query, semantic) =>
          container
            .resolve(RetrieveKnowledgeUseCase)
            .execute(access.accountId, query, semantic),
        ...((tool.name.startsWith("operation_") ||
          ["agents_create", "agents_update"].includes(tool.name)) && {
          operation: (command) =>
            container.resolve(ManageOperationUseCase).execute(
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
    if (error instanceof UnconfirmedActionError) {
      return {
        isError: true,
        content: [
          {
            type: "text",
            text:
              "UNCONFIRMED: check actions_get with actionId " +
              error.actionId +
              " before any further action.",
          },
        ],
        structuredContent: {
          data: null,
          outcome: "unconfirmed",
          code: "UNCONFIRMED",
          retryable: false,
          nextAction: "actions_get",
          actionId: error.actionId,
        },
      };
    }
    if (error instanceof ZodError) {
      const problems = error.issues.map(
        ({ path, message }) => `${path.join(".") || "arguments"}: ${message}`,
      );
      return failed(
        `Invalid arguments. ${problems.join("; ")}`,
        "INVALID_ARGUMENTS",
      );
    }
    if (error instanceof AppError && error.isOperational) {
      // A bad request explains itself; the rest has a message per code.
      const message =
        error.statusCode === 400
          ? error.message
          : i18n.t(`errors:${error.code}`, { lng: "en" });
      return failed(
        `${error.code}: ${message}`,
        error.code,
        args,
        tool.readOnly && [429, 503].includes(error.statusCode),
      );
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
    return failed(
      "Something went wrong in Kacto CRM. Check the current state before retrying.",
      "INTERNAL_ERROR",
    );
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
        { name: "kacto", title: "Kacto CRM", version: "1.0.0" },
        {
          instructions: [
            identity?.profile &&
              identity.profile !== "full" &&
              `Catalog profile: ${identity.profile}.`,
            identity?.agent &&
              !offered.some((tool) => !tool.readOnly) &&
              "Read-only tools. Do not take work or change records.",
            instructionsFor(
              names,
              !!identity?.agent,
              identity?.agent?.instructions,
            ),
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
