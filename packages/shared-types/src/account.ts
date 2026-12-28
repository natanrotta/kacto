import type { ApiTokenAgentAccess } from "./ai-actions.js";

// ------------------------------------------------------------------
// Account — API tokens (`pgo_…`), for `/api/v1` and `/api/mcp`. A token only
// authenticates: what an agent may do is the agent's policy.
// ------------------------------------------------------------------

/** Who a send may reach: `anyone`, or only `known` people, who already wrote
 *  to the device. No token carries it any more; the send use cases still take it. */
export const API_TOKEN_RECIPIENT_RULES = ["anyone", "known"] as const;

export type ApiTokenRecipientRule = (typeof API_TOKEN_RECIPIENT_RULES)[number];

/** `GET /account/api-tokens` item. Never carries the secret. */
export interface ApiTokenDTO {
  id: string;
  name: string;
  /** `all`: every agent of the account, the ones created later too. */
  agentAccess: ApiTokenAgentAccess;
  /** The agents it may connect as, when `selected`. */
  agentIds: string[];
  /** Display-safe fragment (`pgo_abcd…wxyz`) — never the secret. */
  prefix: string;
  createdAt: string;
  /** Refreshed on a cache miss only, so it lags by up to the cache TTL. */
  lastUsedAt: string | null;
}

/** `POST /account/api-tokens` body. */
export interface CreateApiTokenRequestDTO {
  name: string;
  agentAccess: ApiTokenAgentAccess;
  agentIds?: string[];
}

/** `POST /account/api-tokens` 201 — the only time the clear token exists
 *  outside its hash. */
export interface CreateApiTokenResponseDTO {
  token: string;
  apiToken: ApiTokenDTO;
}

/** Optional discovery filters. They never grant access to a tool. */
export const MCP_PROFILES = [
  "full",
  "agent",
  "analytics",
  "inbox",
  "crm",
  "queue",
  "campaigns",
] as const;
export type McpProfile = (typeof MCP_PROFILES)[number];

/** An MCP tool as the model reads it, for the reference of the dashboard. */
export interface McpToolReferenceDTO {
  name: string;
  title: string;
  description: string;
  /** Changes nothing. A tool that writes is an action of the agent's policy:
   *  it runs, waits for the user's approval, or is refused. */
  readOnly: boolean;
  /** JSON Schema of its arguments. */
  inputSchema: {
    type: "object";
    properties: Record<string, unknown>;
    required?: string[];
  };
}

/** An MCP prompt: a ready task that names the tools it uses. */
export interface McpPromptReferenceDTO {
  name: string;
  title: string;
  description: string;
  arguments: { name: string; description: string }[];
  tools: string[];
}

/** `GET /developer/mcp`: what the MCP server offers, from the server itself. */
export interface McpReferenceDTO {
  /** What the server tells the model when it connects. */
  instructions: string;
  tools: McpToolReferenceDTO[];
  prompts: McpPromptReferenceDTO[];
}

/** Account-wide accent, independent of each member's light/dark preference. */
export const ACCOUNT_THEMES = [
  "default",
  "navy",
  "ocean",
  "cyan",
  "petrol",
  "teal",
  "jade",
  "forest",
  "moss",
  "indigo",
  "violet",
  "lavender",
  "orchid",
  "plum",
  "berry",
  "rose",
  "ruby",
  "cherry",
  "wine",
  "slate",
  "onyx",
] as const;
export type AccountTheme = (typeof ACCOUNT_THEMES)[number];

export interface AccountBrandingDTO {
  displayName: string | null;
  theme: AccountTheme;
  /** A small PNG data URL used for the rail and the tab icon. */
  logo: string | null;
}

export const BRAND_LOGO_SIZE = 96;
export const BRAND_NAME_LIMIT = 60;
export const DEFAULT_BRANDING: AccountBrandingDTO = {
  displayName: null,
  theme: "default",
  logo: null,
};
