import { resolveApiUrl } from "@/core/http/apiUrl";

/** The MCP connection of one agent: the agent's key is in the URL. */
export function agentMcpUrl(agentKey: string): string {
  return `${resolveApiUrl()}/mcp/a/${encodeURIComponent(agentKey)}`;
}
