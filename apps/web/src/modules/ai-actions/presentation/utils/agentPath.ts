import { ROUTE_PATHS } from "@/app/router/RoutePaths";

export const AGENT_PARAM = "agent";

/** Opens one agent over the list of them. */
export const agentPath = (id: string): string =>
  `${ROUTE_PATHS.aiActions}?tab=agents&${AGENT_PARAM}=${id}`;
