import type { Block, ContextGetArgs } from "../dto/mcp-context-tool.dto";

export interface TemplateHead {
  id: string;
  name: string;
  revision?: unknown;
}
export interface ContextHead {
  contactId: string | null;
  contactTemplates?: TemplateHead[];
  dealTemplates?: TemplateHead[];
  chat?: {
    deviceId: string;
    agentId: string | null;
    userId: string | null;
    windowClosesAt: string | null;
    type: string;
    isGroup: boolean;
  };
  messages?: unknown;
  live: Partial<Record<Block, unknown>>;
}

export interface ContextSource {
  head(
    accountId: string,
    args: ContextGetArgs,
    selected: ReadonlySet<Block>,
    agentId?: string,
    channels?: readonly string[],
  ): Promise<ContextHead>;
}
