import { MAX_AGENTS_PER_ACCOUNT } from "@kacto/shared-types";
import { ConflictError } from "@shared/error";
import { ErrorCodes } from "@shared/error/error-codes";

export function assertAgentCapacity(existing: number) {
  if (existing >= MAX_AGENTS_PER_ACCOUNT) {
    throw new ConflictError(
      "The account reached its limit of agents",
      undefined,
      ErrorCodes.AGENT_LIMIT_REACHED,
    );
  }
}
