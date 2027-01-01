import type { ErrorCode } from "@kacto/shared-types";

/**
 * Any API or network failure, with a typed `code` to branch on. `string` keeps
 * a code newer than this bundle (or a client-side one like `NETWORK_ERROR`)
 * from breaking anything.
 */
export class AppError extends Error {
  public readonly code: ErrorCode | string;
  public readonly statusCode: number;
  public readonly details?: unknown;

  constructor(
    message: string,
    code: ErrorCode | string = "UNKNOWN_ERROR",
    statusCode = 500,
    details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
    this.code = code;
    this.statusCode = statusCode;
    this.details = details;
  }
}
